import React, { useCallback, useState, useEffect } from "react";
import {
  ReactFlow,
  Background,
  Controls,
  Panel,
  useReactFlow,
  ReactFlowProvider,
  SelectionMode,
  BackgroundVariant,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { useGraphStore, NodeData } from "../store/useGraphStore";
import { CustomNode } from "./CustomNode";
import { 
  Search, Plus, Trash2, Check, ChevronRight, Loader2, Zap, 
  GitMerge, MousePointer2, Hand, MessageSquare, History, X,
  Settings2, ArrowLeft, Maximize2
} from "lucide-react";
import { v4 as uuidv4 } from "uuid";
import { Drawer } from "vaul";
import Markdown from "react-markdown";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const nodeTypes = {
  custom: CustomNode,
};

function GraphInner() {
  const nodes = useGraphStore((state) => state.nodes);
  const edges = useGraphStore((state) => state.edges);
  const isSelectionMode = useGraphStore((state) => state.isSelectionMode);
  const hiddenNodes = useGraphStore((state) => state.hiddenNodes);
  const onNodesChange = useGraphStore((state) => state.onNodesChange);
  const onEdgesChange = useGraphStore((state) => state.onEdgesChange);
  const onConnect = useGraphStore((state) => state.onConnect);
  const addNodes = useGraphStore((state) => state.addNodes);
  const addEdges = useGraphStore((state) => state.addEdges);
  const pruneNode = useGraphStore((state) => state.pruneNode);
  const approveNode = useGraphStore((state) => state.approveNode);
  const setSelectionMode = useGraphStore((state) => state.setSelectionMode);
  const resetGraph = useGraphStore((state) => state.resetGraph);
  const setOnBranch = useGraphStore((state) => state.setOnBranch);

  const { screenToFlowPosition } = useReactFlow();
  const [prompt, setPrompt] = useState("");
  const [isGenerating, setIsGenerating] = useState(false);
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [isHistoryOpen, setIsHistoryOpen] = useState(false);
  const [isMergeConfigOpen, setIsMergeConfigOpen] = useState(false);
  const [mergeInstructions, setMergeInstructions] = useState("");
  const [chatHistory, setChatHistory] = useState<{ id: string; title: string; nodes: any[]; edges: any[] }[]>([]);
    const [aiSource, setAiSource] = useState<"gemini" | "llama" | null>(null);

  // Filter out hidden nodes and their connected edges
  const visibleNodes = nodes.filter(n => !hiddenNodes.has(n.id));
  const visibleEdges = edges.filter(e => !hiddenNodes.has(e.source) && !hiddenNodes.has(e.target));

  const handleInitMap = useCallback(async () => {
    if (!prompt.trim()) return;
    setIsGenerating(true);
    
    // Save current graph to history before resetting if it's not empty
    if (nodes.length > 0) {
      const rootNode = nodes.find(n => n.data.isRoot);
      setChatHistory(prev => [{
        id: uuidv4(),
        title: rootNode?.data.prompt.slice(0, 30) + "..." || "Untitled Chat",
        nodes: [...nodes],
        edges: [...edges]
      }, ...prev]);
    }
    
    resetGraph();

    try {
      const response = await fetch("/api/init-map", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt }),
      });

      if (!response.ok) {
        throw new Error(`API error: ${response.status}`);
      }

      const result = await response.json();
      
      const rootId = uuidv4();
      setAiSource(result.source);

      const rootNode = {
        id: rootId,
        type: "custom",
        position: { x: 0, y: 0 },
        data: {
          prompt: prompt,
          response: result.response,
          category: "Root" as const,
          status: "Approved" as const,
          isRoot: true,
        },
      };

      addNodes([rootNode]);
      setPrompt("");
    } catch (error) {
      console.error("Failed to init map:", error);
    } finally {
      setIsGenerating(false);
    }
  }, [prompt, nodes, edges, resetGraph, addNodes]);

  const handleBranch = useCallback(async (nodeId: string, deepDivePrompt: string) => {
    const parentNode = nodes.find((n) => n.id === nodeId);
    if (!parentNode) return;

    setIsGenerating(true);
    try {
      const response = await fetch("/api/branch-context", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          parentPrompt: parentNode.data.prompt,
          parentResponse: parentNode.data.response,
          userQuery: deepDivePrompt,
        }),
      });

      if (!response.ok) {
        throw new Error(`API error: ${response.status}`);
      }

      const result = await response.json();
      
      setAiSource(result.source);

      // Calculate position for the new single node
      const childrenCount = edges.filter(e => e.source === nodeId).length;
      const newNodeId = uuidv4();
      const newNode = {
        id: newNodeId,
        type: "custom",
        position: { 
          x: parentNode.position.x + (childrenCount - 1) * 350, 
          y: parentNode.position.y + 350 
        },
        data: {
          prompt: deepDivePrompt,
          response: result.response,
          category: "General" as const,
          status: "Generated" as const,
        },
      };

      const newEdge = {
        id: uuidv4(),
        source: nodeId,
        target: newNodeId,
        animated: true,
      };

      addNodes([newNode]);
      addEdges([newEdge]);
    } catch (error) {
      console.error("Failed to branch:", error);
    } finally {
      setIsGenerating(false);
    }
  }, [nodes, edges, addNodes, addEdges]);

  const handleMerge = useCallback(async () => {
    const selectedNodes = nodes.filter(n => n.selected);
    if (selectedNodes.length < 2) return;

    setIsGenerating(true);
    setIsMergeConfigOpen(false);
    try {
      const nodeData = selectedNodes.map(n => ({
        prompt: n.data.prompt,
        response: n.data.response
      }));

      const response = await fetch("/api/merge-contexts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          nodes: nodeData,
          guidelines: mergeInstructions,
        }),
      });

      if (!response.ok) {
        throw new Error(`API error: ${response.status}`);
      }

      const result = await response.json();
      setAiSource(result.source);

      setMergeInstructions("");

      // Calculate average position
      const avgX = selectedNodes.reduce((acc, n) => acc + n.position.x, 0) / selectedNodes.length;
      const avgY = selectedNodes.reduce((acc, n) => acc + n.position.y, 0) / selectedNodes.length;

      const newNodeId = uuidv4();
      const newNode = {
        id: newNodeId,
        type: "custom",
        position: { x: avgX, y: avgY + 350 },
        data: {
          prompt: "Synthesized Merge",
          response: result.response,
          category: "Merged" as const,
          status: "Generated" as const,
        },
      };

      const newEdges = selectedNodes.map(n => ({
        id: uuidv4(),
        source: n.id,
        target: newNodeId,
        animated: true,
        style: { stroke: "#f97316", strokeWidth: 2 }
      }));

      addNodes([newNode]);
      addEdges(newEdges);
    } catch (error) {
      console.error("Failed to merge:", error);
    } finally {
      setIsGenerating(false);
    }
  }, [nodes, addNodes, addEdges, mergeInstructions]);

  useEffect(() => {
    setOnBranch(handleBranch);
  }, [setOnBranch, handleBranch]);

  const selectedNode = nodes.find((n) => n.id === selectedNodeId);
  const selectedNodesCount = nodes.filter(n => n.selected).length;

  const loadFromHistory = (historyItem: any) => {
    useGraphStore.setState({ 
      nodes: historyItem.nodes, 
      edges: historyItem.edges,
      hiddenNodes: new Set() 
    });
    setIsHistoryOpen(false);
  };

  return (
    <div className="w-full h-screen bg-[#0a0a0c] text-white overflow-hidden relative">
      <ReactFlow
        nodes={visibleNodes}
        edges={visibleEdges}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onConnect={onConnect}
        nodeTypes={nodeTypes}
        onNodeClick={(_, node) => {
          if (!isSelectionMode) {
            setSelectedNodeId(node.id);
          }
        }}
        onPaneClick={() => setSelectedNodeId(null)}
        fitView
        selectionOnDrag={isSelectionMode}
        panOnDrag={!isSelectionMode}
        selectionMode={isSelectionMode ? SelectionMode.Full : SelectionMode.Partial}
      >
        <Background 
          variant={BackgroundVariant.Dots} 
          color="#ffffff" 
          gap={32} 
          size={1} 
          className="opacity-[0.07]" 
        />
        <Controls />
        
        <Panel position="top-left" className="flex flex-col gap-2 m-4">
          <div className="bg-black/40 backdrop-blur-md p-4 rounded-2xl border border-white/10">
            <h1 className="text-xl font-bold bg-gradient-to-r from-blue-400 to-purple-400 bg-clip-text text-transparent">
              Gemini Context-Maps
            </h1>
            <p className="text-[10px] uppercase tracking-[0.2em] opacity-40 font-bold mt-1">
              Graph-of-Thought Engine v1.0
            </p>
          </div>

          <div className="flex gap-2">
            <button
              onClick={() => setIsHistoryOpen(!isHistoryOpen)}
              className={cn(
                "p-3 rounded-xl backdrop-blur-md border border-white/10 transition-all",
                isHistoryOpen ? "bg-white text-black" : "bg-black/40 text-white hover:bg-white/5"
              )}
              title="Chat History"
            >
              <History size={20} />
            </button>
            
              {aiSource && (
                <div className={cn(
                  "px-3 py-2 rounded-xl backdrop-blur-md border transition-all text-[10px] font-bold uppercase tracking-widest flex items-center gap-2",
                  aiSource === "gemini"
                    ? "bg-blue-500/10 border-blue-500/30 text-blue-300"
                    : "bg-orange-500/10 border-orange-500/30 text-orange-300"
                )}>
                  <div className="w-1.5 h-1.5 rounded-full" style={{
                    backgroundColor: aiSource === "gemini" ? "#93c5fd" : "#fed7aa"
                  }} />
                  {aiSource === "gemini" ? "Gemini" : "Local AI"}
                </div>
              )}

            <div className="flex bg-black/40 backdrop-blur-md p-1 rounded-xl border border-white/10 w-fit">
              <button
                onClick={() => setSelectionMode(false)}
                className={cn(
                  "p-2 rounded-lg transition-all flex items-center gap-2 text-xs font-bold",
                  !isSelectionMode ? "bg-white text-black" : "text-white/60 hover:text-white"
                )}
                title="Pan Mode (Drag to move canvas)"
              >
                <Hand size={14} />
                Pan
              </button>
              <button
                onClick={() => setSelectionMode(true)}
                className={cn(
                  "p-2 rounded-lg transition-all flex items-center gap-2 text-xs font-bold",
                  isSelectionMode ? "bg-orange-500 text-white" : "text-white/60 hover:text-white"
                )}
                title="Selection Mode (Select multiple nodes via checkboxes)"
              >
                <MousePointer2 size={14} />
                Select
              </button>
            </div>
          </div>
          
          {isHistoryOpen && (
            <div className="bg-black/60 backdrop-blur-xl p-2 rounded-2xl border border-white/10 w-64 max-h-[400px] overflow-y-auto animate-in fade-in slide-in-from-left-4 duration-300">
              <div className="px-3 py-2 border-b border-white/5 mb-2">
                <span className="text-[10px] font-bold uppercase tracking-widest opacity-40">Chat History</span>
              </div>
              {chatHistory.length === 0 ? (
                <div className="p-4 text-center">
                  <p className="text-xs opacity-30 italic">No previous chats</p>
                </div>
              ) : (
                <div className="space-y-1">
                  {chatHistory.map((item) => (
                    <button
                      key={item.id}
                      onClick={() => loadFromHistory(item)}
                      className="w-full text-left px-3 py-2.5 rounded-xl hover:bg-white/5 transition-all group flex items-center gap-3"
                    >
                      <div className="p-2 rounded-lg bg-white/5 group-hover:bg-blue-500/20 transition-colors">
                        <MessageSquare size={14} className="group-hover:text-blue-400" />
                      </div>
                      <span className="text-xs truncate opacity-60 group-hover:opacity-100">{item.title}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}
          
          {isSelectionMode && (
            <div className="bg-orange-500/10 border border-orange-500/20 p-2 rounded-lg animate-in fade-in slide-in-from-left-2">
              <p className="text-[10px] text-orange-400 font-medium">
                Click the checkboxes on nodes to select them for merging.
              </p>
            </div>
          )}
        </Panel>

        {selectedNodesCount > 1 && (
          <Panel position="top-center" className="m-4 flex flex-col items-center gap-2">
            <div className="flex bg-black/40 backdrop-blur-md p-1 rounded-2xl border border-white/10 shadow-2xl">
              <button
                onClick={() => setIsMergeConfigOpen(true)}
                className="flex items-center gap-2 text-white/60 hover:text-white px-4 py-3 rounded-xl text-sm font-bold transition-all"
              >
                <Settings2 size={18} />
                Guidelines
              </button>
              <div className="w-[1px] bg-white/10 my-2" />
              <button
                onClick={handleMerge}
                disabled={isGenerating}
                className="flex items-center gap-2 bg-orange-500 text-white px-6 py-3 rounded-xl text-sm font-bold hover:bg-orange-600 transition-all disabled:opacity-50"
              >
                {isGenerating ? <Loader2 className="animate-spin" size={18} /> : <GitMerge size={18} />}
                Merge {selectedNodesCount} Contexts
              </button>
            </div>
          </Panel>
        )}

        <Panel position="bottom-center" className="w-full max-w-2xl px-4 pb-8">
          <div className="bg-zinc-900/80 backdrop-blur-xl p-2 rounded-2xl border border-white/10 shadow-2xl flex items-center gap-2">
            <input
              type="text"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleInitMap()}
              placeholder="Design a sustainable supply chain..."
              disabled={isGenerating}
              className="flex-1 bg-transparent border-none outline-none px-4 py-2 text-sm placeholder:opacity-30 disabled:opacity-20"
            />
            <button
              onClick={handleInitMap}
              disabled={isGenerating || !prompt.trim()}
              className="bg-white text-black px-4 py-2 rounded-xl text-sm font-bold hover:bg-zinc-200 transition-colors disabled:opacity-50 flex items-center gap-2"
            >
              {isGenerating ? <Loader2 className="animate-spin" size={16} /> : <Zap size={16} />}
              Generate Map
            </button>
          </div>
        </Panel>
      </ReactFlow>

      {/* Merge Instructions Modal */}
      {isMergeConfigOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/60 backdrop-blur-md animate-in fade-in duration-300">
          <div className="bg-zinc-900 border border-white/10 w-full max-w-lg rounded-3xl p-8 shadow-2xl space-y-6">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="p-3 bg-orange-500/20 rounded-2xl text-orange-400">
                  <Settings2 size={24} />
                </div>
                <div>
                  <h3 className="text-xl font-bold">Merge Guidelines</h3>
                  <p className="text-xs opacity-40">Describe how Gemini should synthesize these contexts</p>
                </div>
              </div>
              <button onClick={() => setIsMergeConfigOpen(false)} className="p-2 hover:bg-white/5 rounded-full transition-colors">
                <X size={20} />
              </button>
            </div>

            <textarea
              value={mergeInstructions}
              onChange={(e) => setMergeInstructions(e.target.value)}
              placeholder="Example: Synthesize these two views while prioritizing technical constraints and removing redundant financial data..."
              className="w-full h-40 bg-black/40 border border-white/5 rounded-2xl p-4 text-sm focus:outline-none focus:ring-1 focus:ring-orange-500/50 transition-all resize-none"
            />

            <div className="flex gap-3 pt-2">
              <button 
                onClick={() => setIsMergeConfigOpen(false)}
                className="flex-1 px-6 py-3 rounded-xl border border-white/10 text-sm font-bold hover:bg-white/5 transition-all"
              >
                Cancel
              </button>
              <button 
                onClick={handleMerge}
                disabled={isGenerating}
                className="flex-3 px-6 py-3 rounded-xl bg-orange-500 text-white text-sm font-bold hover:bg-orange-600 transition-all flex items-center justify-center gap-2"
              >
                {isGenerating ? <Loader2 className="animate-spin" size={18} /> : <GitMerge size={18} />}
                Confirm Merge
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Large Node Viewer */}
      <Drawer.Root open={!!selectedNodeId} onOpenChange={(open) => !open && setSelectedNodeId(null)}>
        <Drawer.Portal>
          <Drawer.Overlay className="fixed inset-0 bg-black/60 backdrop-blur-md z-[60]" />
          <Drawer.Content className="fixed inset-0 md:inset-4 bg-[#0a0a0a] border border-white/10 flex flex-col md:rounded-[32px] overflow-hidden z-[70] shadow-2xl focus:outline-none">
            {selectedNode && (
              <div className="flex flex-col h-full">
                {/* Title for accessibility, hidden visually if needed, but here we use it for the header */}
                <div className="sr-only">
                  <Drawer.Title>Node Details: {selectedNode.data.prompt}</Drawer.Title>
                  <Drawer.Description>Detailed view of the AI response and context for this node.</Drawer.Description>
                </div>
                {/* Header */}
                <div className="px-8 py-6 border-b border-white/5 flex items-center justify-between bg-black/20">
                  <div className="flex items-center gap-6">
                    <button 
                      onClick={() => setSelectedNodeId(null)}
                      className="p-3 rounded-full hover:bg-white/5 transition-all border border-white/5"
                    >
                      <ArrowLeft size={24} />
                    </button>
                    <div>
                      <div className="flex items-center gap-3 mb-1">
                        <span className="text-[10px] font-bold uppercase tracking-[0.2em] px-2 py-1 rounded bg-blue-500/10 text-blue-400 border border-blue-500/20">
                          {selectedNode.data.category}
                        </span>
                        <div className="w-1 h-1 rounded-full bg-white/20" />
                        <span className="text-[10px] font-bold uppercase tracking-[0.2em] opacity-40">
                          ID: {selectedNode.id.split('-')[0]}
                        </span>
                      </div>
                      <h2 className="text-xl font-bold opacity-70 line-clamp-1">{selectedNode.data.prompt}</h2>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <button
                      onClick={() => approveNode(selectedNode.id)}
                      className={cn(
                        "p-3 rounded-2xl border transition-all flex items-center gap-3",
                        selectedNode.data.status === "Approved" ? "bg-emerald-500 text-white border-emerald-400" : "bg-white/5 border-white/10 text-white hover:bg-white/10"
                      )}
                    >
                      <Check size={20} />
                      <span className="text-sm font-bold">Approve</span>
                    </button>
                    <button 
                      onClick={() => setSelectedNodeId(null)}
                      className="p-3 rounded-2xl bg-white/5 border border-white/10 hover:bg-white/10 transition-all"
                    >
                      <X size={20} />
                    </button>
                  </div>
                </div>

                {/* Content Split */}
                <div className="flex-1 overflow-hidden flex flex-col md:flex-row">
                  {/* Prompt sidebar (Optional, but good for context) */}
                  <div className="w-full md:w-80 border-r border-white/5 p-8 bg-black/10 overflow-y-auto hidden md:block">
                    <h4 className="text-[10px] font-bold uppercase tracking-widest opacity-30 mb-4">Original Prompt</h4>
                    <p className="text-sm opacity-60 leading-relaxed italic">
                      "{selectedNode.data.prompt}"
                    </p>
                    
                    <div className="mt-12 space-y-6">
                      <div>
                        <h4 className="text-[10px] font-bold uppercase tracking-widest opacity-30 mb-2">Node Status</h4>
                        <div className="flex items-center gap-2">
                          <div className={cn("w-2 h-2 rounded-full", 
                            selectedNode.data.status === "Approved" ? "bg-emerald-400" : 
                            selectedNode.data.status === "Generated" ? "bg-blue-400" : "bg-red-400"
                          )} />
                          <span className="text-sm font-medium">{selectedNode.data.status}</span>
                        </div>
                      </div>
                      
                      <div>
                        <h4 className="text-[10px] font-bold uppercase tracking-widest opacity-30 mb-2">Child Branches</h4>
                        <div className="text-2xl font-bold font-mono">
                          {edges.filter(e => e.source === selectedNode.id).length}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Main Response Area */}
                  <div className="flex-1 p-8 md:p-12 overflow-y-auto bg-black/5 custom-scrollbar">
                    <div className="max-w-4xl mx-auto">
                      <h4 className="text-[10px] font-bold uppercase tracking-widest opacity-30 mb-8 flex items-center gap-3">
                        <div className="w-8 h-[1px] bg-white/10" />
                        Structured Workspace
                      </h4>
                      <div className="prose prose-invert prose-blue prose-lg max-w-none 
                        prose-p:leading-relaxed prose-p:mb-8 
                        prose-headings:mt-12 prose-headings:mb-6
                        prose-ul:my-8 prose-li:my-3
                        prose-strong:text-blue-400 prose-code:text-purple-300
                        opacity-90">
                        <Markdown>
                          {selectedNode.data.response}
                        </Markdown>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Footer Actions */}
                {!selectedNode.data.isRoot && (
                  <div className="p-6 border-t border-white/5 bg-black/20">
                    <div className="max-w-3xl mx-auto flex items-center gap-4">
                      <div className="flex-1 bg-white/5 rounded-2xl border border-white/10 flex items-center pr-2 group focus-within:border-blue-500/50 transition-all shadow-inner">
                        <input 
                          type="text" 
                          placeholder="Continue the conversation from this point..."
                          className="flex-1 bg-transparent border-none outline-none px-6 py-4 text-sm"
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              handleBranch(selectedNode.id, (e.target as HTMLInputElement).value);
                              (e.target as HTMLInputElement).value = "";
                              setSelectedNodeId(null);
                            }
                          }}
                        />
                        <button className="p-3 rounded-xl bg-white text-black hover:bg-zinc-200 transition-all font-bold text-xs flex items-center gap-2">
                        <ChevronRight size={16} />
                        Explore
                      </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </Drawer.Content>
        </Drawer.Portal>
      </Drawer.Root>
    </div>
  );
}

export default function GraphCanvas() {
  return (
    <ReactFlowProvider>
      <GraphInner />
    </ReactFlowProvider>
  );
}
