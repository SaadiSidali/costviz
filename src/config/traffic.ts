import { RouteMode } from "./values";

export const flowColors = {
  forward: "#1266dc",
  return: "#ce4b23",
  internet: "#5d8fe3",
  private: "#169381",
  idle: "#97a6bc",
  sceneForward: "#65cfff",
  sceneReturn: "#ffab65",
  scenePrivate: "#36debf",
} as const;
export const routeOptions = [
  {
    value: RouteMode.auto,
    label: "Auto · match private network",
    description:
      "Infer a private path from matching provider, network, region and zone. Otherwise model internet transfer.",
    meta: "Useful while sketching a topology",
  },
  {
    value: RouteMode.private,
    label: "Private / peered path",
    description:
      "Use for an intentional private connection. Cross-zone, region, peering and gateway charges may still apply; cross-provider paths need private connectivity.",
    meta: "Network isolation does not guarantee free transfer",
  },
  {
    value: RouteMode.public,
    label: "Public internet",
    description:
      "Use for publicly reachable endpoints or services in different clouds. Egress and processing may be charged even when ingress is free.",
    meta: "White activity dots on the route",
  },
];

export const directOptions = [
  {
    value: "",
    label: "Direct · no extra processing resource",
    description:
      "No gateway is added to this logical route. Transfer charges still follow its endpoints and network path.",
  },
];
