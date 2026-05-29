import { create } from "zustand";
import { Node, Edge, addEdge, Connection, applyNodeChanges, applyEdgeChanges, NodeChange, EdgeChange } from "@xyflow/react";
import { v4 as uuidv4 } from "uuid";

export type NodeCategory = "Root" | "General" | "Merged";

export interface NodeData extends Record<string, unknown> {
  prompt: string;
  response: string;
  category: NodeCategory;
  status: "Generated" | "Approved" | "Pruned";
  isRoot?: boolean;
  onBranch?: (id: string, prompt: string) => void;
}

interface GraphState {
  nodes: Node<NodeData>[];
  edges: Edge[];
  isSelectionMode: boolean;
  hiddenNodes: Set<string>;
  onNodesChange: (changes: NodeChange<Node<NodeData>>[]) => void;
  onEdgesChange: (changes: EdgeChange[]) => void;
  onConnect: (connection: Connection) => void;
  setNodes: (nodes: Node<NodeData>[]) => void;
  setEdges: (edges: Edge[]) => void;
  addNodes: (newNodes: Node<NodeData>[]) => void;
  addEdges: (newEdges: Edge[]) => void;
  pruneNode: (nodeId: string) => void;
  approveNode: (nodeId: string) => void;
  toggleNodeSelection: (nodeId: string) => void;
  setSelectionMode: (mode: boolean) => void;
  toggleCollapse: (nodeId: string) => void;
  setOnBranch: (fn: (id: string, prompt: string) => void) => void;
  onBranch?: (id: string, prompt: string) => void;
  resetGraph: () => void;
}

export const useGraphStore = create<GraphState>((set, get) => ({
  nodes: [],
  edges: [],
  isSelectionMode: false,
  hiddenNodes: new Set(),
  setOnBranch: (fn) => set({ onBranch: fn }),
  onNodesChange: (changes) => {
    set({
      nodes: applyNodeChanges(changes, get().nodes),
    });
  },
  onEdgesChange: (changes) => {
    set({
      edges: applyEdgeChanges(changes, get().edges),
    });
  },
  onConnect: (connection) => {
    set({
      edges: addEdge(connection, get().edges),
    });
  },
  setNodes: (nodes) => set({ nodes }),
  setEdges: (edges) => set({ edges }),
  addNodes: (newNodes) => set({ nodes: [...get().nodes, ...newNodes] }),
  addEdges: (newEdges) => set({ edges: [...get().edges, ...newEdges] }),
  pruneNode: (nodeId) => {
    set({
      nodes: get().nodes.map((node) =>
        node.id === nodeId ? { ...node, data: { ...node.data, status: "Pruned" } } : node
      ),
    });
  },
  approveNode: (nodeId) => {
    set({
      nodes: get().nodes.map((node) =>
        node.id === nodeId ? { ...node, data: { ...node.data, status: "Approved" } } : node
      ),
    });
  },
  toggleNodeSelection: (nodeId) => {
    set({
      nodes: get().nodes.map((node) =>
        node.id === nodeId ? { ...node, selected: !node.selected } : node
      ),
    });
  },
  setSelectionMode: (mode) => set({ isSelectionMode: mode }),
  toggleCollapse: (nodeId) => {
    const { edges, hiddenNodes } = get();
    const newHiddenNodes = new Set(hiddenNodes);
    
    // Recursive function to find all children
    const getChildren = (id: string): string[] => {
      return edges
        .filter(e => e.source === id)
        .map(e => e.target);
    };

    const allChildren: string[] = [];
    const stack = getChildren(nodeId);
    while (stack.length > 0) {
      const current = stack.pop()!;
      allChildren.push(current);
      stack.push(...getChildren(current));
    }

    const isCurrentlyCollapsed = allChildren.length > 0 && allChildren.every(id => newHiddenNodes.has(id));

    if (isCurrentlyCollapsed) {
      allChildren.forEach(id => newHiddenNodes.delete(id));
    } else {
      allChildren.forEach(id => newHiddenNodes.add(id));
    }

    set({ hiddenNodes: newHiddenNodes });
  },
  resetGraph: () => set({ nodes: [], edges: [], hiddenNodes: new Set() }),
}));
