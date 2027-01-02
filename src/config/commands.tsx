import {
  Undo2,
  Redo2,
  Box,
  CircleHelp,
  GitCompareArrows,
  Layers3,
  LayoutGrid,
  Link2,
  Maximize,
  Plus,
  Settings2,
  SlidersHorizontal,
} from "lucide-react";
import { nodeLabel } from "../utils/pricing/billing";
import { editGroup, lineUp, setDragLock } from "../utils/canvas/selection";
import { useWorkspace } from "../store/workspace-store";
import { ServiceIcon } from "../components/services/ServiceIcon";
import type { WorkspaceCommand } from "../components/workspace/CommandMenu";
import {
  profileOf,
  managementLabels,
  serviceIds,
  services,
  type ServiceId,
} from "./catalog";
import { Panel, View, type Dialog, type Tool } from "./values";

export function workspaceCommands({
  view,
  setView,
  setPanel,
  beginPlacement,
  showTool,
  openComparison,
  openConnections,
  selectionAction,
  stackReplicas,
  arrangeByProvider,
  arrangeByFlow,
  fit,
  locate,
}: {
  view: View;
  setView: (view: View) => void;
  setPanel: (panel: Dialog) => void;
  beginPlacement: (kind: ServiceId) => void;
  showTool: (id: Tool) => void;
  openComparison: () => void;
  openConnections: () => void;
  selectionAction: (action: "copy" | "paste" | "duplicate") => void;
  stackReplicas: boolean;
  arrangeByProvider: () => void;
  arrangeByFlow: () => void;
  fit: () => void;
  locate: (id: string) => void;
}): WorkspaceCommand[] {
  return [
    {
      id: "view-settings",
      label: "View settings",
      description:
        "Show or hide provider boxes, regions, networks, zones and labels",
      keywords: "configuration visibility clutter boundaries replicas",
      icon: <Settings2 size={19} />,
      run: () => setPanel(Panel.view),
    },
    {
      id: "arrange-flow",
      label: "Arrange by request flow",
      description: "Lay out downstream services in columns from left to right",
      icon: <LayoutGrid size={19} />,
      keywords: "automatic layout connections dependencies",
      run: arrangeByFlow,
    },
    {
      id: "arrange-providers",
      label: "Arrange by provider",
      description:
        "Separate providers, regions, VPCs and zones to see network boundaries",
      icon: <LayoutGrid size={19} />,
      keywords: "AWS Google Azure group layout network boundary",
      run: arrangeByProvider,
    },
    {
      id: "undo", label: "Undo edit", description: "Ctrl/Cmd + Z",
      keywords: "history back", icon: <Undo2 size={19} />, run: useWorkspace.getState().undo,
    },
    {
      id: "redo", label: "Redo edit", description: "Ctrl/Cmd + Shift + Z",
      keywords: "history forward", icon: <Redo2 size={19} />, run: useWorkspace.getState().redo,
    },
    ...(["copy", "paste", "duplicate"] as const).map(action => ({
      id: "clipboard-" + action,
      label: { copy: "Copy selection", paste: "Paste services", duplicate: "Duplicate selection" }[action],
      description: "Ctrl/Cmd + " + { copy: "C", paste: "V", duplicate: "D" }[action] + " · Services and internal links in this tab",
      icon: <Layers3 size={19} />,
      run: () => selectionAction(action),
    })),
    ...[true, false].map(locked => ({
      id: locked ? "pin" : "unpin",
      label: locked ? "Lock selection against dragging" : "Unlock selection for dragging",
      description: "Applies to stacked families. Layout commands still move nodes.",
      keywords: "pin unpin drag position",
      icon: <Layers3 size={19} />,
      run: () => {
        const { project, setProject, setNotice, readOnly } = useWorkspace.getState();
        if (readOnly) return setNotice("This project is read-only.");
        const nodes = setDragLock(project.nodes, locked, stackReplicas);
        if (nodes === project.nodes) return setNotice("Select nodes first.");
        setProject({ ...project, nodes });
      },
    })),
    ...(["x", "y"] as const).map(axis => ({
      id: "align-" + axis,
      label: axis === "x" ? "Align selected in a row" : "Align selected in a column",
      description: "Distribute selected nodes with equal gaps",
      keywords: axis === "x" ? "horizontal spacing" : "vertical spacing",
      icon: <LayoutGrid size={19} />,
      run: () => {
        const { project, setProject, setNotice, readOnly } = useWorkspace.getState();
        if (readOnly) return setNotice("This project is read-only.");
        try { setProject({ ...project, nodes: lineUp(project.nodes, axis, stackReplicas) }); }
        catch (error) { setNotice(error instanceof Error ? error.message : "Cannot align selection."); }
      },
    })),
    ...(["group", "select", "ungroup"] as const).map((action) => ({
      id: "selection-" + action,
      label: { group: "Group selected nodes", select: "Select whole group", ungroup: "Ungroup nodes" }[action],
      description: "Ctrl/Cmd-click nodes, then run this command",
      keywords: "selection move together",
      icon: <Layers3 size={19} />,
      run: () => {
        const { project, setProject, setNotice } = useWorkspace.getState();
        const nodes = editGroup(project.nodes, action);
        if (nodes === project.nodes) setNotice("Select nodes with Ctrl/Cmd-click first.");
        else setProject({ ...project, nodes }, action !== "select");
      },
    })),
    ...useWorkspace.getState().project.nodes.map(node => {
      const profile = profileOf(node);
      return {
        id: "locate-" + node.id,
        label: "Zoom to " + nodeLabel(node),
        description: [node.id, profile.provider, profile.region].filter(Boolean).join(" · "),
        keywords: "search find locate canvas " + node.data.kind,
        icon: <Maximize size={19} />,
        run: () => locate(node.id),
      };
    }),
    ...serviceIds.map((kind) => ({
      id: "service-" + kind,
      label: "Add " + services[kind].name,
      description:
        services[kind].provider +
        " · " +
        services[kind].category +
        " · " +
        managementLabels[services[kind].management] +
        " · click canvas to place",
      icon: <ServiceIcon kind={kind} small />,
      keywords:
        kind +
        " " +
        services[kind].category +
        " " +
        services[kind].provider +
        " " +
        managementLabels[services[kind].management],
      run: () => beginPlacement(kind),
    })),
    {
      id: Panel.services,
      label: "Open service library",
      description: "Browse and drag services into your stack",
      icon: <Plus size={19} />,
      run: () => showTool(Panel.services),
    },
    {
      id: Panel.usage,
      label: "Adjust shared usage",
      description: "Users, downloads, storage, requests and caching",
      icon: <SlidersHorizontal size={19} />,
      run: () => showTool(Panel.usage),
    },
    {
      id: Panel.costs,
      label: "Show cost estimate",
      description: "Live breakdown, expected range and exports",
      icon: <Layers3 size={19} />,
      run: () => showTool(Panel.costs),
    },
    {
      id: "compare",
      label: "Compare stacks",
      description: "Compare alternatives with the same usage",
      icon: <GitCompareArrows size={19} />,
      run: openComparison,
    },
    {
      id: Panel.connections,
      label: "Manage connections",
      description: "Connect services without dragging",
      icon: <Link2 size={19} />,
      run: openConnections,
    },
    {
      id: Panel.templates,
      label: "Use a starter template",
      description:
        "16 system design problems · VPS, hybrid and managed clouds; general starters",
      icon: <LayoutGrid size={19} />,
      run: () => setPanel(Panel.templates),
    },
    {
      id: "fit",
      label: "Fit stack to view",
      description: "Bring your whole architecture into focus",
      icon: <Maximize size={19} />,
      run: fit,
    },
    {
      id: "dimension",
      label: view === View.diagram ? "Switch to 3D" : "Switch to 2D",
      description: "Explore another dimension of your architecture",
      icon: <Box size={19} />,
      keywords: "2d 3d",
      run: () => setView(view === View.diagram ? View.scene : View.diagram),
    },
    {
      id: Panel.pricing,
      label: "Pricing and assumptions",
      description: "Rate sources and what the model includes",
      icon: <CircleHelp size={19} />,
      run: () => setPanel(Panel.pricing),
    },
  ];
}
