# Verification

Checked locally on December 30, 2026.

## Regions, VPCs and availability-zone visualization

- `npm test`: 113 tests pass. Five new cases cover nested region/network/AZ identities and containment, canonical zone aliases, same-AZ/private/cross-AZ/public/private-peering classifications, gateway excursions, managed/CDN/no-AZ placement and non-overlapping nested arrangement. Existing pricing, project round-trip and 3D geometry tests continue to pass.
- A mixed seven-node local stack displayed two providers, three regions, four networks and five AZ/placement boxes in both views. Routes showed Private · same AZ, Private · cross-AZ, Internet · cross-AZ · cross-network, Private · cross-region and Internet · cross-provider. The cross-region inspector included both complete placements and the explicit peering/VPN/private-endpoint assumption.
- Editing the reader's AZ from us-east-1b to us-east-1a through the existing rich picker merged it into the writer's AZ box and changed the route label from Private · cross-AZ to Private · same AZ. The mounted 3D canvas was retained, and autosave stored the canonical zone. A custom test fixture was used in an isolated browser context; the user's stored draft was not modified.
- At 375 × 812 with reduced motion, both views kept the toolbar inside the viewport without horizontal page overflow; region/network/zone labels had finite positions, icons loaded and no native select/datalist menus or console warnings/errors were observed. These are browser-emulated checks, not physical-device or screen-reader verification.
- TypeScript and the production `/costviz/` build pass; Vite retains its existing large-chunk warning. Provider prices, routing charges, schema version and workflow configuration are unchanged. Existing freehand positions remain unchanged until Arrange by provider is used. Grouping and private routing reflect configured planning assumptions, not discovered or verified infrastructure. Hosted-site verification and deployment polling remain omitted.

## 3D recovery and provider segmentation

- `npm test`: 108 tests pass. New tests cover configured deployment/billing provider grouping, audience exclusion, hosted Llama ownership, cross-provider gateway excursions, non-overlapping arranged bounds, unchanged cost/settings/IDs, and finite tube/arrow/packet geometry for collapsed, straight and reversed connections.
- Reproduced a blank workspace by going offline before the first lazy 3D import. With the error boundary, the same failure displays recovery controls, keeps the workspace mounted and retains all five starter nodes. Return to 2D restores the nodes. This establishes a failure path; the user's exact browser/GPU failure was not directly observed.
- Injected WebGL context-creation failure displays the graphics fallback without losing the stack. Forcing `WEBGL_lose_context` on a healthy scene displays the fallback, and Retry 3D creates a healthy scene again. Four repeated 2D/3D switches finish with one canvas. Pause/resume and arranging a mounted 3D scene retain the same canvas rather than allocating another renderer.
- Mixed AWS, Custom host and Google AI stacks display labelled provider rectangles in 2D and matching floor boundaries in 3D. Arrange by provider separates their bounds; crossing labels include AWS → Google AI. The connector retains a single route and paid/free ingress styling. Existing positions and pricing inputs remain unchanged until explicitly arranged.
- At 375 × 812 with reduced motion, both views fit without horizontal page overflow; the toolbar remains inside the viewport, 3D labels have finite positions, provider labels are present and rendered icons load. These checks use browser emulation, not a physical mobile device or the user's graphics hardware.
- TypeScript and the production `/costviz/` build pass. The locally served production build loads the lazy 3D chunk, provider labels and icons without console warnings/errors. Vite's existing large-chunk warning remains. Hosted-site verification and deployment polling remain omitted at the user's request.

## Named AI task comparisons

- `npm test`: 104 tests pass. Four new cases cover named image/chat/coding configurations, every task input and override, independent saved copies, rename ID/order preservation, duplicate/blank/overlong names, invalid identities/active selection/task data and legacy two-model migration.
- Browser checks saved Product images with 1,234 image results and an independent Support chat copy with 100 chat runs. Switching restored each task/count without changing the other name. Rename, deletion with settings retained in Working draft, and Undo restored the expected records. Reload retained the active Chat production comparison and its inputs.
- A native textbox-fill and button-click path created a third name without requiring a separate manual blur. Shared fields and rich dropdowns remain in use. At 375 × 812 with reduced motion, the named library was 321px wide with no horizontal page overflow, native select/datalist menus or console warnings/errors. This is browser emulation, not a physical-device or screen-reader check.
- Names and settings stay in local browser storage; no cloud sync or paid model calls were added. Current catalogue prices are applied when loading saved inputs. Hosted-site verification remains omitted.

## Multi-model AI ranking

- `npm test`: 100 tests pass. Added coverage verifies four-way image ranking, full shared batches, stable ties and zero batches, override ownership after sorting, multi-model persistence, corrupt saved-state rejection, legacy pair/duplicate-slot migration, and compatible model selection after task changes.
- Browser checks migrated a saved pair with a 500-token Sunburst override, added all four image models and ranked the custom $16.00 budget first. Editing that model to 3,000 tokens moved its $91.00 budget to last while preserving its model/key/override. The two Google plans shared the lowest displayed budget after that change.
- Switching to chat and adding all compatible choices produced 30 models in ascending cost order. CSV contained 30 ranked model columns, matching model IDs and per-action rows. Reload retained all 30 selections and shared task settings.
- At 375 × 812 with reduced motion, the ranking table kept its horizontal scroll within a 319px region with no page overflow or native select/datalist menus. Cards retain the existing single-column mobile layout. Browser emulation does not establish physical-device or screen-reader conformance.
- Published rates and image mappings were reused unchanged. No inference or image-quality benchmark was run, and hosted-site verification remains omitted.

## Same-task AI comparison

- `npm test`: 97 tests pass. New coverage verifies full identical batches, shared prompt/retry/media/search inputs, provider-specific size/quality mappings, 1K/2K image costs, separate custom token overrides, zero batches, text/document/coding/vision eligibility, saved comparison validation and unchanged builder projects.
- Local browser: the default 1,000-image / 1K / medium-target comparison showed $44.47 for OpenAI Sunburst and $33.90 for Gemini Nano Banana 3, including the shared 200-token prompt. Low-target OpenAI changed to $25.72 while Google's native resolution budget stayed $33.90; the displayed lower-cost side and savings switched accordingly. Quality non-equivalence is stated beside the controls and in the mappings.
- CSV inspection found the shared task, exact size, requested quality, both output mappings, model prices and per-action costs. Moving to 2K updated both provider budgets. Stored settings survived viewport changes; the existing floating-panel layout may require reopening the comparison on the other viewport.
- At 375 × 812 with reduced motion, cards stacked in one column at 321px with no horizontal overflow, broken images, native select/datalist menus or console warnings/errors. This is browser emulation rather than physical-device or screen-reader verification.
- No paid image generation or visual-quality benchmarking was performed. Published calculator values and user estimates are planning inputs, not invoice guarantees or claims of equal output quality. Hosted-site verification remains omitted.

## Guided AI tasks, frontier additions and image billing

- `npm test`: 91 tests pass. Six new cases retain all original model IDs/rates, verify the additional routed/frontier/image plans, action-ledger totals, retries, search/overhead, document/image input accounting, context thresholds, image output units, old-draft migration, malformed/unsupported tasks and ChatGPT seats independent of API traffic.
- Additional data: 17 API choices in `public/ai-additions.json` (eight OpenRouter frontier routes, three Meta Llama routes, two direct text models and four image generators). The original 17 choices remain. ChatGPT subscription seats have Plus and clearly labelled editable Pro budgets. Model creator and billed route are distinguished.
- Local browser task selection changed Google Gemini Hydrogen to Nano Banana 3 for image creation. Ten tasks with 1K images showed $0.4035/month; two steps and the 2K preset changed the budget to $1.143/month. The action ledger separately showed prompt text, text/thinking output and generated image tokens, matching the headline total. No billable inference or image generation was performed.
- At 375 × 812 with reduced motion, the action ledger measured 295px wide with no horizontal overflow, native select/datalist menus or broken rendered images. Source links, per-task precision and planning-estimate labels were visible. This is browser emulation, not a physical-device or screen-reader check.
- Images, document text and tool/search operations are cost assumptions, not predicted activity. OpenAI image sizes/quality require measured or calculator-derived token inputs. Unsupported media, actual provider invoice reconciliation and account-specific quotas remain unverified. Live Pages verification is intentionally omitted at the user's request.

## LLM provider costs

- `npm test`: 85 tests pass. New cases verify uncached input/output, cache reads and short-TTL writes without double billing, per-node traffic shares, sensitivity ranges, inclusive long-context boundaries, overrides, identical comparison workloads, legacy migration, malformed token inputs and all 17 model/tier selections across six providers.
- TypeScript and the production `/costviz/` build pass; the existing Vite large-chunk warning remains. Original provider artwork loads from six local SVGs without broken images. No API keys, paid inference requests, dependencies or workflow changes were added.
- Production browser controls changed a 10K-call Sol estimate from $90 to $72 at 50% cached reads / 10% writes, then to $3.65 when choosing Luna. The picker displayed input/output/cache prices and model notes. The separate AI tokens line item matched the total. Autosave/reload retained the model, token inputs and cache shares.
- The comparison menus selected OpenAI Sol and DeepSeek Flash presets under the AI group, using the same shared input assumptions. The shared LLM form reused the house numeric controls without native select/datalist menus. At 375 × 812 with reduced motion the form fit without horizontal overflow. No browser warnings/errors were observed.
- Model prices and sources are manually dated in `public/llm-pricing.json`; infrastructure refresh does not advance these dates. Tool/media/cache-retention charges, regional premiums, nonstandard tiers, taxes and account discounts remain outside token estimates. No live invoice, physical-device or screen-reader verification, and no Pages deployment.

## Database topology, zones and regional prices

- `npm test`: all 80 tests pass, including writer/read/standby roles, HA bundle billing, minimum and full-copy replica disks, topology validation, regional SKU rates, custom overrides, legacy zone aliases, replication transfer and JSON round-trips.
- The provider refresh completed with 94 region/SKU references across six external providers. Imported values carry source/SKU, review/effective date and region. Automated AWS, Azure and Hetzner feeds are supplemented by dated, manually reviewed Google Cloud, Contabo and Cloudflare inputs. Remaining services and regions retain editable estimates; see `docs/pricing-sources.md`.
- TypeScript and `NODE_ENV=production npm run build -- --base=/costviz/` pass. The preview served with the same base path loads the pricing snapshot and all 94 references, with no broken rendered images or browser warnings/errors. Vite still reports its existing large-chunk warning.
- Browser controls added two RDS readers to one writer, with zones us-east-1a/b/c, two replication connections and $13.98/month per instance. Autosave/reload retained all roles and routes. Source/SKU/date/minimum-disk information appeared in the settings card. Zero replication usage displays an explicit warning.
- The production preview added a self-hosted failover standby as a separately billed $20.55/month instance, with a no-reads label. Managed standby inclusion and matching single-instance reader prices are verified in model tests.
- At 375 × 812 with reduced motion, the topology card and controls fit the viewport with no horizontal overflow or native select/datalist menus. Desktop and production controls remain usable. This is browser emulation, not a physical-device or screen-reader check.
- No cloud accounts were connected, database infrastructure provisioned or promoted, live invoices reconciled, or Pages deployment triggered. Pricing coverage is scoped rather than exhaustive.

## Shared settings controls and design reference

- `design.md` records the canvas, floating-panel, pricing, routing, artwork, accessibility and shared-control decisions, including the rule against native select/datalist menus.
- `npm test`: 69 tests pass. New coverage preserves custom labels, deduplicates suggestions, retains empty/public networks, avoids collisions with the custom-value action and rejects native dropdown/raw-input regressions in settings screens.
- TypeScript, formatting and the production `/costviz/` build pass. The preview retains the $155.28 starter estimate, restores custom R2 region/zone/network labels, opens the shared region menu and loads icons without errors. The refactored connection form submits its original service IDs. Vite's existing large-chunk warning remains.
- The R2 region picker displays the rich global/reference option and custom-value action. Regions, zones and networks reuse the same picker and labelled editor. Enter saved trimmed custom region/zone labels; reload retained them and an empty public-network name. Escape and a blank required region preserved the previous value. Provider/region-matched VPC suggestions included Team VPC and excluded the audience node.
- Number fields retain native range/step/finite checks: 2.5 vCPU was rejected and reverted to 4; changing RAM to 16 GB updated the Contabo card from $7 to $14. The shared viewer-delivery switch changed the saved boolean. Text, numeric and select controls share 46px minimum height, 10px radius and one set of styling tokens; all setting labels point to their actual controls.
- At 375 × 812 with reduced motion, the deployment controls fit their panel, text uses 16px and the custom region menu stays inside the viewport without animation or horizontal overflow. Cancelling the custom editor returns focus to the region picker. No browser warnings/errors were reported. Physical-device and screen-reader checks are not included; Pages deployment remains manual.

## Rich pickers and operating-model guidance

- `npm test`: 65 tests pass, including four new checks for provider/model guidance and plan metadata. Base hourly prices use 730 hours/month; separate disk/transfer rates remain separate, and missing prices are not described as free.
- TypeScript and the production `/costviz/` build pass. The production preview loads the rich plan options, local icons and saved custom rates. Vite's existing large-chunk warning remains. RDS/Cloud SQL engine options include brief compatibility/use-case guidance alongside their budget assumptions.
- All nine native dropdowns were replaced across the service library, node plan/provider settings, comparisons, connection endpoints/routes/gateways and traffic animation controls. Editable region/network text suggestions remain available. Operating-model filtering changes only the library; it does not change existing nodes or claim to turn a self-hosted database into a managed product.
- Browser checks exercised managed/self-hosted filtering, type-ahead, arrow navigation, End, Enter and Escape cancellation with focus retained. Contabo plan selection reset capacity and changed the cost from $7 to $10; confirming the current plan retained a $15 custom monthly override. Outside dismissal closed the menu. Rich options expose their labels/descriptions through combobox/listbox semantics following the [W3C pattern](https://www.w3.org/WAI/ARIA/apg/patterns/combobox/).
- Connection form values retained their instance IDs, created the intended VPS → Azure route, and prevented duplicates. Selecting a private route and a NAT gateway persisted on that route. Comparison options retain Storage & delivery / Full stacks / Your architectures groups; selecting R2 in both columns showed the same $9.07 estimate without altering builder nodes.
- Desktop, 375 × 812 portrait and 812 × 375 landscape emulation showed menus outside panel clipping, within the viewport, with no horizontal overflow or browser warnings/errors. Reduced motion removed the menu animation. A native click selected VPS 8 in mobile emulation and changed the cost to $18; Tab closed the menu and moved to the CPU input. The route illustration picker selected center → endpoints. These checks do not establish physical-device or screen-reader conformance. Pages deployment remains manual.

## Node resource cards and arrow layering

- `npm test`: all 61 tests pass. Six new capacity tests cover CPU/RAM/included-disk scaling, plan minimums, replicas, rate overrides, separately billed disks, legacy draft migration, comparison snapshots and malformed sizing inputs. Existing pricing examples and all selectable-plan round-trips still pass.
- TypeScript and `NODE_ENV=production npm run build -- --base=/costviz/` pass. The production preview was served with `npm run preview -- --port 4181 --base=/costviz/`; the shell's inherited `NODE_ENV=development` was overridden for this build. Vite's existing large-chunk warning remains.
- Native browser controls opened the Contabo VPS card by clicking the node. Changing RAM from 8 to 16 GB and replicas from one to two changed the card and canvas from $7 to $28/month. Selecting VPS 6 reset CPU/RAM/SSD to 6/12/200 and showed $20 for two instances. Autosave and reload retained those settings. The production preview also showed $40 after changing RAM to 24 GB at two replicas. Switching to Lambda showed its own memory/duration/CPU-time fields.
- Relevant resource controls precede optional deployment/operating notes, and the cost stays visible while scrolling. The production settings-button path invoked one entrance animation. Full-width inputs and selects fit desktop and 375 × 812 mobile emulation without horizontal overflow. Reduced motion suppressed the entrance animation and visible packet activity.
- Each tested 2D route retained one visible line. The transparent marker carrier follows the packet elements in SVG paint order, placing arrowheads above dots without drawing a second connector. 3D arrow cones use foreground layering; the production scene rendered six labels without broken images or browser/WebGL errors.
- Custom sizing is a proportional planning budget, not provider SKU matching or an invoice quote. No physical-device checks, live invoice reconciliation, or Pages deployment were performed for this revision.

## Hetzner, Contabo and directional ingress

- `npm test`: 55 tests pass. TypeScript and the `/costviz/` production build pass. The production preview loads all 64 distinct SVGs with no broken images or browser errors/warnings and retains the $155.28 starter estimate. Vite's existing large-chunk warning remains.
- The catalogue now has 113 entries, adding 15 Hetzner/Contabo families and actual local provider artwork. Operating-model badges appear in the library, nodes, inspector, comparison, 3D labels and CSV configuration exports. PostgreSQL deployed to either provider stays self-hosted; managed hosting, storage and control planes have distinct labels.
- Model coverage includes monthly replica budgets, included boot-disk assumptions, shared object-storage base fees/capacity, outbound quota shared across routes, viewer/backend quota consumption, explicit marginal-rate overrides, internal/provider-zone transfer and gateway internet detection. Existing model tests and all selectable-plan round-trips remain in the suite.
- Browser checks verified one visible connector per route: four routes produced four visible path elements. Free/paid directional fees remain in the inspector, including a $30.00/month return-ingress override. A single amber connector marks any paid direction; dotted teal marks both directions free. Zero-traffic paid rates remain marked paid.
- The bidirectional “meet” pattern used the same SVG path with opposing 0 → 0.5 and 1 → 0.5 segments. Their measured positions were within one screen pixel of the expected path positions. The “spread” control changed them to 0.5 → 0 and 0.5 → 1. One-way segments are covered by unit tests. Labels sit off the line.
- White internet dots and teal private dots animate on the single connector. Pause removed activity. The 3D view rendered the same single-path pattern, ownership labels and active particles without WebGL errors; pausing stopped its animation render loop.
- Mobile 375 × 812 emulation with reduced motion had no horizontal overflow, no visible activity dots and no broken images. Physical-device checks and live provider invoice reconciliation are not included.
- Prices remain editable USD planning budgets, with provider references and capacity/region limitations in `docs/providers-and-traffic.md`. Pages deployment remains manual.

## Expanded catalogue and provider networking

- `npm test`: 40 tests pass. The catalogue test exercises all 98 entries and 244 selectable plans/budgets, their local icon paths, JSON round-trips and finite totals. Existing pricing examples still pass.
- Tests cover independent database instances and replicas, legacy draft migration, saved comparisons, shared free quotas and R2 rounding, shared Workers Paid fees/inclusions, internal-only buckets, BigQuery scans, and corrupt deployment/rate/route data.
- Network cases include private same-zone traffic, AWS and Google cross-zone differences, Azure same-region/public transfer and VNet peering budgets, cross-region and cross-provider routes, explicit ingress overrides, traffic in both directions, gateway base fees, NAT processing and cross-zone gateway hops, and endpoint deduplication.
- Native browser controls: Ctrl+K added a second PostgreSQL instance; naming, provider selection and replica count updated the canvas and persisted. Switching Azure B1s → B2s changed compute; overriding its hourly rate changed the total and marked the instance as a planning estimate.
- The connection editor changed a 200 GB forward / 40 GB return AWS route to public internet, showing $21.60 transfer with the inferred rates reflected in its inputs. Cross-provider and NAT routes showed separate egress, ingress and processing. No broken images or desktop horizontal overflow were observed.
- `npm run build -- --base=/costviz/`: TypeScript and production build pass. The local `/costviz/` preview loads all 62 distinct SVG assets, restores the starting estimate ($155.28), and reports no initial browser errors/warnings. Vite's existing large-chunk warning remains; Three.js loads on demand.
- The production comparison preserves the default $132.26 S3 + CloudFront versus $9.07 R2 example. Azure Blob and Google Cloud Storage alternatives show $222.05 and $303.42 with the same default workload and clearly labelled planning rates.
- Reloading a production draft retained two PostgreSQL instances with independent provider/plan settings and a cross-provider route. The 3D view shows their distinct Primary DB / Replica DB labels. Mobile emulation at 375 × 812 preserved six nodes without horizontal page overflow; this is not a physical-device check.
- Existing GitHub Actions remain unchanged: push-to-main Tests, and manually triggered Pages deployment. Hosted-site verification and cloud invoice reconciliation are not part of these checks.

- `npm run build`: TypeScript and production build passed. Vite reports large bundles; the Three.js view loads separately on demand.
- `npm test`: 17 cost-model, comparison, and validation tests passed.
- Production preview: rendered five starter nodes and the $155.28/month example estimate; pricing JSON returned HTTP 200; no browser errors or warnings. Three.js was not loaded on initial page load.
- Desktop browser: service addition, the drag/drop event path, sliders, EKS worker count, direct-versus-CDN connections, templates, JSON/CSV content generation, and saved-state restoration after reload were checked.
- 375 × 812 mobile emulation with reduced motion: no horizontal page overflow; every architecture node fit the canvas. The mobile library and native connection dialog worked. This is browser emulation, not a physical phone check.
- Numeric editing: an input could be cleared and replaced; invalid negative values reverted to the last valid value without changing the persisted configuration.
- Pricing outage: a simulated failed request showed an error and disabled estimate export; retry recovered once fetching was restored.
- Three.js: the scene rendered with positioned service labels. A simulated WebGL context loss hid the canvas and displayed a recovery message; returning to 2D preserved the stack.
- Lighthouse desktop snapshot: accessibility 100, best practices 100, SEO 100, with no contrast or visible-label/name failures. These automated scores do not establish complete accessibility conformance.

No cloud-provider accounts were connected or infrastructure provisioned. Live bill reconciliation and additional regions are outside this version. See README and the in-app pricing dialog for the model’s assumptions and exclusions.

## GitHub Pages build

- `npm test`: 17 tests passed before initializing the public repository.
- `npm run build -- --base=/costviz/`: TypeScript and the static build passed.
- The production preview at `/costviz/` loaded the example estimate, pricing JSON, favicon, and all seven provider SVGs. Both home links resolved to `/costviz/`. The lazy-loaded 3D chunk loaded from `/costviz/assets/` and rendered without browser errors or warnings.
- The test workflow triggers only on pushes to `main`. The deployment workflow exposes only `workflow_dispatch`, tests before building, and limits deployment to `main`.
- The Pages publishing source is GitHub Actions. Deployment remains manual; this UI revision was checked locally and has not been deployed or verified on the hosted site.

## Canvas workspace

- The saved stack opens directly on a canvas that matches the viewport in both desktop and 375 × 812 mobile emulation, without page overflow.
- Services, usage, costs, service configuration, connections, and comparisons use draggable, collapsible floating panels. A native pointer drag, keyboard arrow movement, click-to-move controls, collapse/expand, and layout restoration after reload were exercised. Panel bounds keep controls in the viewport; compact and desktop layouts are stored separately.
- Ctrl+K focuses a searchable command menu. Service selection enters placement mode; canvas click and a second Enter add the selected service. Escape cancels without adding a node. The resulting nodes persisted after reload.
- Opening shared usage from comparison brings its floating panel forward; cost estimates continue updating. Existing custom comparisons and provider images are reused.
- Switching the inspector between database and Kubernetes nodes displayed each service's own saved values. Settings remain editable without a blocking dialog.
- Mobile defaults collapse the services/cost panels and keep usage closed until requested, leaving the canvas and zoom controls accessible.
- `npm test`: 20 tests pass, including panel-boundary tests alongside the existing model and comparison tests.
- The `/costviz/` production preview fills the viewport, restores the starting stack, fetches pricing and all provider images, opens Ctrl+K, and renders the lazy-loaded 3D scene. No browser errors/warnings were reported. The production workspace Lighthouse snapshot scored 100 for accessibility, best practices, and SEO; automated scores do not establish full accessibility conformance.

## Shared-workload comparison and provider artwork

- The production build renders the S3 + CloudFront versus R2 comparison at $132.26 and $9.07/month for the default workload. Each alternative receives 500 GB of storage and the same downloads independently; it does not split usage between the cards.
- Shared users/download sliders, monthly/yearly views, matching-cost ties, and the common free-allowance switch were exercised. High traffic increased both estimates without NaN or overflow.
- Saved a builder architecture, changed the live PostgreSQL hourly rate from $0.025 to $0.05, and compared current versus saved. The saved configuration stayed at its original rate; the comparison reflected the $18.25/month difference with shared usage.
- Saved architectures survived reload. Removing the test snapshot retained the other state; the original builder draft was restored after testing.
- Comparison CSV content includes both stack names, cost categories, ranges, shared inputs, pricing metadata, and each service configuration. Download content generation was checked without writing to the browser's Downloads folder.
- Seven original provider SVGs load from the app's own origin. Their source links and notices are in `public/icons/README.md`. The 3D view loaded original service images in its labels; browser errors/warnings were absent in the production smoke check.
- At 375 × 812 with mobile and reduced-motion emulation, comparison cards stack vertically, selectors fit, the common allowance checkbox is visible, and there is no horizontal page overflow. At desktop width, the cards render side by side.
