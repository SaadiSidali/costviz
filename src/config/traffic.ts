import { Pattern, RouteMode } from "./values";
export const patternOptions = [
  {
    value: Pattern.meet,
    label: "Endpoints → center",
    description:
      "Opposing dots travel from both services and meet in the middle. Use to emphasize traffic arriving from each side.",
  },
  {
    value: Pattern.split,
    label: "Center → endpoints",
    description:
      "Dots spread from the middle toward both services. Use to emphasize delivery to both ends. This only changes the illustration, not the cost.",
  },
];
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
