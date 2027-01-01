import { expect,it } from "vitest";
import {estimate,makeNode,makeProject,parseRates} from "../models/model";
import snapshot from "../../public/pricing.json";
import {layoutRoutes,routePath} from "../utils/canvas/route-layout";
import {trafficFlow} from "../utils/canvas/traffic-flow";

it("routes around an intervening service and separates shared ports",()=>{
 const nodes=["a","b","c"].map((id,i)=>makeNode("s3",{x:i*300,y:0},id));
 const paths=layoutRoutes(nodes,[{id:"long",source:"a",target:"c"},{id:"short",source:"a",target:"b"}]);
 const long=paths.get("long")!;
 expect(long[0].y).not.toBe(paths.get("short")![0].y);
 expect(long.some(p=>p.y<0||p.y>154)).toBe(true);
 expect(routePath(long)).not.toMatch(/NaN|Infinity/);
});

it("previews requests and replies without charging extra or overriding manual directions",()=>{
 const p=makeProject();
 const rates=parseRates(snapshot);
 const estimateBefore=estimate(p,rates);
 const flow=(source:string,target:string)=>{
 const e=p.edges.find(e=>p.nodes.find(n=>n.id===e.source)?.data.kind===source&&p.nodes.find(n=>n.id===e.target)?.data.kind===target)!;
 const route=estimateBefore.routes.find(r=>r.id===e.id)!;
 return {e,route,preview:trafficFlow(p,e,route,true)};
 };
 const {e,route,preview}=flow("users","cloudfront");
 expect(preview).toMatchObject({modeled:true,pattern:"both"});
 expect(preview.back).toContain("files");
 expect(trafficFlow(p,e,{...route,forwardGB:0,returnGB:50},true)).toMatchObject({modeled:false,pattern:"return",forward:""});
 expect(estimate(p,rates)).toEqual(estimateBefore);
 p.workload.cacheHit=100;
 expect(flow("cloudfront","s3").preview.pattern).toBe("idle");
});
