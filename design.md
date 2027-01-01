# Cost Viz design decisions

This is the reference for interface changes. Keep it up to date when changing an interaction or adding a control. Reuse the components below instead of introducing another visual treatment.

## Workspace

- The stack is the product: open directly on a full-screen, Excalidraw-like canvas.
- Configuration, usage, estimates and comparisons live in movable, collapsible floating panels. Keep their positions in local storage and their controls inside the viewport.
- Clicking a service opens its settings card with a short slide/fade. Keep the live cost visible while scrolling, and put the service's editable resources before longer explanatory notes.
- Ctrl/Cmd+K is the quick-command entry point for adding services and other canvas actions.
- Respect reduced motion for card/menu entrances and traffic particles. Motion illustrates an action or connection; it is not live telemetry.

## Provider boundaries and 3D recovery

- Show selected boundary levels in 2D and matching floors in 3D, defaulting to provider outlines only. **View settings** independently switches providers, regions, networks, zones, service details, connection labels and replica stacking; save these preferences separately from the stack. Use configured deployment/billing providers and keep the audience outside their groups.
- Preserve saved positions where services fit. During dragging, keyboard movement, placement and card resizing, move colliding cards to the nearest free vertical slot without changing the requested x. Reserve space for the whole database family. **Arrange by provider** uses selected boundary levels and resolves overlaps; outlines may still overlap when manually mixing placements.
- Group named read replicas and failover standbys in an indented, readable stack beneath their primary. Label the parent on each member and keep roles, configuration and billing separate. Dragging a member moves its family while stacking is enabled; the switch permits independent positioning. Shorten only the automatically repeated primary-name prefix in replica card titles, retaining the full name in settings and the title tooltip.
- Keep one connector per route. Show the provider path on cross-provider connections and in the connection inspector, including configured gateway excursions. Keep paid/free ingress styling and the existing packet directions independent of grouping.
- A provider outline is a visual group, not a shared VPC, availability zone or transfer waiver. Existing route settings remain responsible for transfer pricing.
- Nest **provider → region → VPC/network → AZ** using the existing deployment fields. Scope identities by the entire path so matching network names across regions/providers remain distinct. Azure uses VNet labels; Google VPCs appear as regional views of the configured network. Canonicalize legacy zone aliases. Label managed placement and unassigned networks explicitly; CDN edges are outside customer VPCs and Hetzner/Contabo defaults make no AZ guarantee.
- Use solid inner network borders and dotted AZ borders in both views, with region/provider outlines dashed. Keep labels legible above 3D service cards. Arrange nested siblings without changing configuration, prices or IDs; freehand positions remain untouched until arranged.
- Always label route transport (Internet/Private) and relevant cross-AZ, cross-region or cross-network boundaries. Inspect every configured gateway leg using the same internet/private rule as costing. The route inspector includes full placements and explicitly states that private mode assumes connectivity; it does not provision or verify peering, VPNs or endpoints. Fee colors/dashes and packet directions retain their existing meaning.
- Isolate the lazy 3D subtree so a missing module or initialization error cannot blank the workspace. Offer a return to 2D and save-before-reload recovery. Handle unavailable/lost graphics contexts and render failures with a retryable fallback.
- Reuse one WebGL renderer while editing a mounted scene or pausing traffic. Dispose scene resources on rebuild and release the context on leaving 3D. Respect reduced motion and cap pixel density to reduce GPU pressure.
- Use role-specific 3D forms: server racks, container pods, database cylinders, object buckets, disk enclosures, memory boards, message envelopes, routers, edge clouds, discovery globes, search lenses, charts, monitors, function processors and AI accelerators. These are conceptual representations; decorative rack/pod counts do not imply provisioned capacity. Keep the existing footprint, service artwork, provider accents, names, costs and database-role labels. Place labels above the model and make every visible mesh select its service. Batch details by material and dispose geometry/materials once when rebuilding.

## Shared form components

Use `src/components/shared/SettingsField.tsx` for settings fields:

| Component             | Use                                                                                                     |
| --------------------- | ------------------------------------------------------------------------------------------------------- |
| `SelectField`         | A labelled, fixed choice such as plan, provider, route or gateway.                                      |
| `EditableSelectField` | Suggestions plus a custom value, including region, availability zone and private network.               |
| `TextField`           | Names and other free text; trim and commit on blur or Enter, revert with Escape.                        |
| `NumberField`         | Capacity, usage and prices; keep native numeric validity, bounds, step and intermediate input handling. |
| `ToggleField`         | Boolean settings, including viewer delivery and eligible free allowances.                               |

`SelectField` and `EditableSelectField` both use `src/components/shared/RichSelect.tsx`. Library filters and comparison headings may use `RichSelect` directly when their existing context supplies the visible label. Do not create a second dropdown implementation. `Connections` imports its number fields from the shared module, not from a service inspector.

Do not add native `<select>` or `<datalist>` menus. Their browser/OS popup cannot match this interface. A source-level test protects that rule. An editable picker offers **Use a custom value…**, then reveals the shared text field; it never silently substitutes a suggestion for an existing custom value. The custom action must not collide with a saved value.

The stack-name header, service search, command search and the existing reusable usage sliders keep their task-specific compact layouts. They are not alternate implementations of settings fields. Native input elements remain appropriate inside shared components for browser validation, keyboard entry and assistive technology.

## Visual language

- Shared control tokens live in `src/styles/form-controls.css`: 46px minimum height, 10px radius, lavender border/focus colors, dark purple text and a subtle white-to-lavender surface.
- Text fields, number fields and select triggers share `.form-control`. Change these tokens once; avoid per-panel input borders, heights, padding or font overrides.
- Use visible labels associated with the actual input/trigger ID, consistent 7px field spacing and short helper text. Mobile controls use 16px text to avoid focus zoom.
- Toggles use the same switch treatment everywhere, with a 44px minimum label target. Checked state is also communicated semantically.
- Menus have a soft shadow, rounded surface, highlighted/selected states, a checkmark and readable descriptions. Long values wrap instead of disappearing.
- Use the existing local service/provider artwork through `ServiceIcon`, and Lucide for interface actions. Keep icons decorative beside readable names; do not invent provider logos.

## Picker behavior

- Render menus outside scrollable panels so they are not clipped. Inside a native modal, portal the menu into its dialog so it remains in the accessible, interactive top layer; otherwise use the document body. Bound menus to the viewport and open above the trigger when that fits better.
- Arrow keys and Home/End navigate, type-ahead jumps to a choice, Enter/Space commits, Escape cancels, and Tab closes and continues normal focus navigation. Pointer selection returns focus to the trigger.
- Merely inspecting a menu, cancelling it, or confirming the current plan must preserve saved values and custom prices.
- Custom text commits on blur or Enter. Escape restores the previous value. Required text cannot be saved empty; only private-network names intentionally permit empty values.
- Offer provider-specific availability-zone names: AWS region/letter names, Google Cloud zone names and Azure logical zone numbers. Normalize legacy letter labels when classifying traffic. AWS/Azure labels are account/subscription mapped; product availability still needs confirmation. Custom zones remain editable planning labels. Hetzner, Contabo and Cloudflare locations must not imply guaranteed independent availability zones; R2 placement remains provider managed.
- Private network suggestions come from relevant network nodes in the same provider and region. An empty network means public routing; matching names alone never waive provider, zone, region, gateway or transfer charges.

## Decision support and pricing

- System design starters reuse the template modal, shared problem/provider pickers and selectable cards. Show three deployment tiers with a provider choice for the managed tier, using the same initial workload for every alternative. Keep monthly previews, source links, constraints, upgrade guidance and explicit load/download controls. Stack comparison detects the loaded canvas instead of advertising unrelated starter presets; named snapshots remain available for deliberate comparison.
- Each opening of **Compare stacks** starts in stack mode with the live canvas as Stack A and all services kept in Stack B. Show a keep/replacement choice for each independent service, with replicas following their SQL writer and unsupported resources explicitly kept. Combine any selected swaps in a validated independent copy. Hosting filters and service visibility filters retain selections. Include dedicated VM budgets for movable software, shared workload and full directional transfer costs; missing cross-provider GB or Pub/Sub throughput suppress savings claims and is marked in CSV. Apply saves the current project in comparisons before updating the canvas and retaining its name/usage. Saved stacks can be applied to recover earlier versions. Do not guess equivalence for unknown managed roles or queue ordering. Unused node handles stay hidden until hover, keyboard focus or active connection drawing; keep actual edge ports measured and preserve the Connections form.

- Explain when to use managed, self-hosted and managed-control-plane services, including what maintenance remains the user's responsibility. Filtering an operating model does not convert existing services.
- Show plan capacities, base budgets and useful trade-offs in the picker. Keep full source/operating notes available in the inspector.
- Distinguish reference rates from editable planning estimates. A smaller budget does not establish equal capacity, reliability or features.
- Published regional plans show the SKU, source, review/effective date and minimum disk beside their price. Unsupported regions, future-effective prices and custom sizing stay visibly labelled as planning estimates. Preserve old budget plan IDs and saved overrides when importing references.
- Custom host sizing scales a base planning budget; it is not automatic matching to a purchasable SKU. Keep replicas, disk, runtime and unit-price assumptions explicit.
- Comparisons use the same workload for each architecture independently. Preserve node identity, saved configurations, editable prices and JSON/CSV data when refining controls.

## Guided AI planning

- **Same AI task** is a dedicated comparison mode beside the existing stack comparison. Share the task, batch size, dimensions, quality target, prompt, retries and extra actions; keep provider-specific billing tokens visible and overridable. Use the canonical AI action calculator for both totals and exports. Label these totals per batch, independently of monthly stack sliders.
- Support multiple selected models with Add model, Add all compatible models and Remove, retaining at least two entries. Automatically rank the table, detail cards and CSV by total batch cost. Keep exact ties in selection order; mark all models at the lowest displayed cent as joint lowest. Persist stable entry identities so sorting never transfers a token override to another model. New selections avoid duplicate models; migrate legacy duplicate slots without losing their distinct overrides.
- A shared quality target is not proof of equal visual quality. Show OpenAI's exact calculator mapping and Google's native resolution-based budget; do not invent a matching Google quality tier. Limit automatic size choices to exact dimensions supported by both documented mappings. Reset manual output-token overrides when the task, size, quality or that side's model changes, and explain the reset.
- Persist complete AI task specifications, selections and token overrides across viewport/layout changes and reloads. Opening the canvas Compare button starts with the current stack even if the previous session used Same AI task; that mode remains explicitly selectable with its saved task inputs intact. Validate restored values and preserve existing drafts, saved architectures and corrupt-data recovery.
- Named AI comparisons use the house text field and rich picker, showing task, model count and batch size beside each saved name. Restore complete inputs and stable model identities, not price quotes. Clearly state that settings edits auto-save to the selected name and Save as new creates an independent copy. Working draft detaches the editor. Require unique nonempty names up to 100 characters; failed saves must not overwrite another comparison. Delete preserves the current settings in the working draft and offers Undo. Storage failures belong beside the save controls; all storage remains local to the browser.

- Ask what the user plans to do, using the shared rich picker: chat, coding/agents, documents, image understanding or image creation. Offer compatible actions for the selected service and explain when another service is required. Changing tasks may choose a compatible plan within that provider, but must preserve shared token assumptions. Existing nodes default to their prior one-step text behavior.
- Show actions and their quantities, units, unit prices and monthly charges. Use one shared calculation for the card, estimate, ranges and CSV action export. Keep image input, image output, text/reasoning, cache, search and overhead separate. Count retries/steps explicitly; do not claim to run an action or predict reasoning tokens.
- Price generated images by output tokens, not a universal per-image fee. Google size presets are documented budgets; OpenAI size/quality uses user-entered token estimates from the provider calculator. Label visual tokenization, document page sizes and routing overhead as assumptions.
- Distinguish model creator from billed route, especially Meta Llama through OpenRouter. Keep ChatGPT seat subscriptions separate from OpenAI API tokens and usage limits. Preserve all older model IDs and overrides when adding frontier options.

## Database topology

- Use **writer / primary**, **read replica** and **failover standby** labels. Read capacity and recovery capacity are different decisions. Show roles on both canvas views and in the inspector.
- One node represents one named SQL instance. Keep existing aggregate budgets intact; require an instance count of one before adding named replicas. Each replica has independent placement, sizing and billing, with a replication connection to its writer.
- Managed HA plans include their provider-managed standby and storage. Show that member inside the topology card without creating a duplicate billable node. Separate read replicas start from the matching single-instance price. Self-hosted standby nodes are separately billed.
- Do not guess replication bytes from downloads or request counts. Start replication routes at zero with a visible warning and let users enter WAL/binlog GB. Warn about missing replication connections. Provider-specific same-region waivers apply only to the appropriate path.
- Removing a writer preserves its remaining planner nodes and their budgets as independent writers. This is a diagram edit, not a cloud promotion or failover operation. Role relationships and plan-engine compatibility must survive JSON validation, autosave and comparison exports.

## Routes and accessibility

- LLM nodes reuse the same model picker, fields, operating badges and source display. Keep token usage in the shared `LLMUsage` form in both usage and node settings; changes affect both comparison columns. Distinguish node traffic share from the shared workload. Show uncached input, cached reads, short-TTL writes and output prices with a separate AI cost category. Explain active long-context tiers and cache assumptions. Model price does not establish quality equivalence. Hosted LLM APIs must not appear as deployment options for self-hosted database/VM nodes.

- Draw one visible connector per link. Solid amber indicates paid ingress in at least one direction; dotted teal indicates free ingress in both directions. Keep ingress, egress and processing distinct in the inspector.
- White dots illustrate internet traffic; teal dots illustrate private traffic. One-way motion follows the full link; bidirectional motion meets at the center or spreads from it. Paint arrowheads above dots in 2D and 3D.
- Keep keyboard focus visible and labels/descriptions exposed through combobox/listbox or native input semantics. Do not rely on color, hover or animation alone.
- Test fixed/custom choices, cancellation, persistence, numeric validation, mobile portrait/landscape, reduced motion and panel clipping. Browser checks do not establish physical-device or screen-reader conformance.
