import type { Kind } from "./catalog";
import type { makeProject } from "../models/model";
export const generalStarters = [
  {
    id: "aws",
    title: "The AWS classic",
    description: "A familiar foundation for a growing app.",
    icons: ["cloudfront", "s3", "lambda", "postgres"],
    tag: "A SOLID START",
  },
  {
    id: "edge",
    title: "Life on the edge",
    description: "Global compute meets zero-egress storage.",
    icons: ["workers", "r2"],
    tag: "LEAN & GLOBAL",
  },
  {
    id: "kubernetes",
    title: "Room to scale",
    description: "A managed cluster with a database and storage.",
    icons: ["eks", "postgres", "s3"],
    tag: "CONTAINER READY",
  },
  {
    id: "blank",
    title: "A clean slate",
    description: "Just you, your users, and a little possibility.",
    icons: ["users"],
    tag: "ALL YOURS",
  },
] as const satisfies readonly {
  id: NonNullable<Parameters<typeof makeProject>[0]>;
  title: string;
  description: string;
  icons: readonly Kind[];
  tag: string;
}[];
export const cloudOptions = [
  {
    value: "aws" as const,
    label: "AWS",
    description: "Fargate + RDS + AWS services",
  },
  {
    value: "azure" as const,
    label: "Azure",
    description: "Container Apps + PostgreSQL + Azure services",
  },
  {
    value: "gcp" as const,
    label: "Google Cloud",
    description: "Cloud Run + Cloud SQL + Google services",
  },
];
export const initialProblem = "bitly";
