import React, { memo, useState } from "react";
import { Handle, Position, NodeProps, Node } from "@xyflow/react";
import { useGraphStore, NodeData } from "../store/useGraphStore";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { Zap, Info, Check, ChevronDown, ChevronUp, Send, User, Maximize2, GitMerge } from "lucide-react";

function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

const categoryConfig = {
  General: {
    color: "bg-blue-500/5 border-blue-400/40 text-blue-300 shadow-[0_0_15px_rgba(59,130,246,0.1)]",
    icon: Zap,
    label: "Insight",
    accent: "bg-blue-400/20"
  },
  Merged: {
    color: "bg-amber-500/5 border-amber-400/40 text-amber-300 shadow-[0_0_15px_rgba(245,158,11,0.1)]",
    icon: GitMerge,
    label: "Synthesis",
    accent: "bg-amber-400/20"
  },
  Root: {
    color: "bg-indigo-500/10 border-indigo-400/60 text-indigo-200 shadow-[0_0_25px_rgba(99,102,241,0.2)]",
    icon: Info,
    label: "Origin",
    accent: "bg-indigo-400/30"
  },
};

export const CustomNode = memo(({ id, data, selected }: NodeProps<Node<NodeData>>) => {
  const config = categoryConfig[data.category as keyof typeof categoryConfig] || categoryConfig.General;
  const { isSelectionMode, toggleNodeSelection, toggleCollapse, hiddenNodes, edges, onBranch } = useGraphStore();
  const [branchPrompt, setBranchPrompt] = useState("");

  const hasChildren = edges.some(e => e.source === id);
  const isCollapsed = hasChildren && edges.filter(e => e.source === id).every(e => hiddenNodes.has(e.target));

  // Determine dynamic ring color based on status
  const getStatusStyles = () => {
    if (data.status === "Approved") return "border-emerald-400/60 bg-emerald-500/5 ring-1 ring-emerald-400/30 text-emerald-100";
    if (data.status === "Pruned") return "opacity-30 grayscale blur-[0.2px] border-white/5";
    return ""; // Default to config colors
  };

  const handleBranchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!branchPrompt.trim() || !onBranch) return;
    onBranch(id, branchPrompt);
    setBranchPrompt("");
  };

  return (
    <div
      className={cn(
        "px-5 py-4 rounded-2xl border-2 backdrop-blur-xl transition-all duration-500 min-w-[340px] max-w-[440px] relative flex flex-col gap-4 shadow-2xl",
        config.color,
        getStatusStyles(),
        selected ? "ring-2 ring-white/40 scale-105 z-50 translate-y-[-4px]" : "hover:translate-y-[-2px] hover:shadow-white/5",
        data.status === "Generated" && "border-dashed"
      )}
    >
      {isSelectionMode && (
        <div 
          onClick={(e) => {
            e.stopPropagation();
            toggleNodeSelection(id);
          }}
          className={cn(
            "absolute -top-3 -right-3 w-7 h-7 rounded-full border-2 flex items-center justify-center transition-all cursor-pointer z-50",
            selected 
              ? "bg-orange-500 border-orange-400 text-white scale-110 shadow-lg shadow-orange-500/40" 
              : "bg-zinc-900 border-white/20 text-transparent hover:border-white/40"
          )}
        >
          <Check size={14} strokeWidth={3} />
        </div>
      )}

      {hasChildren && !isSelectionMode && (
        <button
          onClick={(e) => {
            e.stopPropagation();
            toggleCollapse(id);
          }}
          className="absolute -bottom-3 left-1/2 -translate-x-1/2 w-6 h-6 rounded-full bg-zinc-900 border border-white/20 flex items-center justify-center hover:border-white/40 transition-all z-50 shadow-lg"
        >
          {isCollapsed ? <ChevronDown size={14} /> : <ChevronUp size={14} />}
        </button>
      )}

      <Handle type="target" position={Position.Top} className="w-3 h-3 bg-white/20 border-white/10" />
      
      {/* Prompt Header */}
      <div className="flex items-start gap-2 pt-1 border-b border-white/5 pb-2">
        <div className="p-1.5 rounded-lg bg-white/5">
          <User size={14} className="opacity-50" />
        </div>
        <div className="flex-1 overflow-hidden">
          <div className="flex items-center justify-between mb-0.5">
            <p className="text-[10px] font-bold uppercase tracking-widest opacity-30">Prompt</p>
            {!isSelectionMode && <Maximize2 size={10} className="opacity-20" />}
          </div>
          <p className="text-xs font-medium opacity-90 leading-tight line-clamp-2">
            {data.prompt}
          </p>
        </div>
      </div>

      {/* Response Body */}
      <div className="flex-1 overflow-hidden">
        <p className="text-[10px] font-bold uppercase tracking-widest opacity-30 mb-1">Snippet</p>
        <div className="text-sm opacity-60 leading-relaxed line-clamp-4 italic">
          {data.response}
        </div>
      </div>

      {/* Seed Input (Branching) */}
      {!isSelectionMode && data.status !== "Pruned" && (
        <form 
          onSubmit={handleBranchSubmit}
          className="mt-2 relative group"
          onClick={e => e.stopPropagation()}
        >
          <input
            type="text"
            value={branchPrompt}
            onChange={(e) => setBranchPrompt(e.target.value)}
            placeholder="Interrogate this context..."
            className="w-full bg-black/40 border border-white/10 rounded-lg py-2 pl-3 pr-10 text-xs focus:outline-none focus:ring-1 focus:ring-blue-500/50 transition-all placeholder:opacity-30 group-hover:border-white/20 text-white"
          />
          <button
            type="submit"
            disabled={!branchPrompt.trim()}
            className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1 rounded-md bg-blue-500/20 text-blue-400 hover:bg-blue-500 hover:text-white disabled:opacity-0 transition-all"
          >
            <Send size={12} />
          </button>
        </form>
      )}

      <Handle type="source" position={Position.Bottom} className="w-3 h-3 bg-white/20 border-white/10" />
    </div>
  );
});

CustomNode.displayName = "CustomNode";
