# Verification

Checked locally on December 30, 2026.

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
