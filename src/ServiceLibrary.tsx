import {
  ArrowUpRight,
  Check,
  CheckCheck,
  Globe2,
  GripVertical,
  Layers3,
  LayoutGrid,
  Plus,
  Search,
  Settings2,
} from "lucide-react";
import { useState } from "react";
import type { Management } from "./catalog";
import { managementGuidance, managementLabels } from "./catalog";
import ManagementBadge from "./ManagementBadge";
import type { ServiceId } from "./model";
import { serviceIds, services } from "./model";
import RichSelect from "./RichSelect";
import { providerChoices } from "./service-choices";
import { ServiceIcon } from "./ServiceIcon";
import { useWorkspace } from "./workspace-store";

const serviceSubtitle = (id: ServiceId) =>
  id === "eks"
    ? "Managed cluster · EKS"
    : id === "r2"
      ? "Zero egress storage"
      : id === "postgres"
        ? "Relational database"
        : id === "cloudfront"
          ? "Content delivery network"
          : services[id].provider;
const categories = [...new Set(serviceIds.map((id) => services[id].category))];

export default function ServiceLibrary({
  beginPlacement,
  onTemplates,
}: {
  beginPlacement: (id: ServiceId) => void;
  onTemplates: () => void;
}) {
  const nodes = useWorkspace((s) => s.project.nodes);
  const added = new Set(nodes.map((n) => n.data.kind));
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("All services");
  const [managementFilter, setManagementFilter] = useState<Management | "all">(
    "all",
  );
  const filteredIds = serviceIds.filter(
    (id) =>
      `${services[id].name} ${services[id].provider} ${services[id].category} ${managementLabels[services[id].management]}`
        .toLowerCase()
        .includes(search.toLowerCase()) &&
      (filter === "All services" || services[id].provider.includes(filter)) &&
      (managementFilter === "all" ||
        services[id].management === managementFilter),
  );
  return (
    <div className="workspace-library">
      <div className="search-field">
        <Search size={16} aria-hidden="true" />
        <input
          aria-label="Search services"
          placeholder="Find a service…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
        <span>⌕</span>
      </div>
      <div className="library-pickers">
        <RichSelect
          label="Filter service provider"
          value={filter}
          onChange={setFilter}
          options={[
            {
              value: "All services",
              label: "All providers",
              icon: <Globe2 size={19} />,
              description:
                "Explore all providers, then compare their plans with the same usage.",
            },
            ...providerChoices,
          ]}
        />
        <RichSelect
          label="Filter operating model"
          value={managementFilter}
          onChange={(value) => setManagementFilter(value as Management | "all")}
          options={[
            {
              value: "all",
              label: "Managed & self-hosted",
              icon: <Layers3 size={19} />,
              description:
                "Explore both approaches. Managed services reduce platform maintenance; self-hosting gives you more operational control.",
            },
            ...(["managed", "self-hosted", "hybrid", "research"] as const).map(
              (mode) => ({
                value: mode,
                label: managementLabels[mode],
                icon:
                  mode === "managed" ? (
                    <CheckCheck size={19} />
                  ) : (
                    <Settings2 size={19} />
                  ),
                description: `${managementGuidance[mode].use} ${managementGuidance[mode].tradeoff}`,
              }),
            ),
          ]}
        />
        {managementFilter !== "all" && (
          <p className="management-guidance">
            {managementGuidance[managementFilter].tradeoff}
          </p>
        )}
      </div>
      <div className="service-library">
        {categories.map((category) => {
          const ids = filteredIds.filter(
            (id) => services[id].category === category,
          );
          return (
            ids.length > 0 && (
              <section className="service-category" key={category}>
                <h3>
                  {category}
                  <span>{ids.length.toString().padStart(2, "0")}</span>
                </h3>
                {ids.map((id) => (
                  <button
                    key={id}
                    className={`library-service ${added.has(id) ? "is-added" : ""}`}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData("application/costviz", id);
                      e.dataTransfer.effectAllowed = "copy";
                    }}
                    onClick={() => beginPlacement(id)}
                    title={`Add ${services[id].name} instance`}
                  >
                    <ServiceIcon kind={id} small />
                    <span>
                      <strong>{services[id].name}</strong>
                      <small>{serviceSubtitle(id)}</small>
                      <ManagementBadge kind={id} />
                    </span>
                    {added.has(id) ? (
                      <Check size={14} className="added-check" />
                    ) : (
                      <Plus size={15} className="add-plus" />
                    )}
                    <GripVertical size={14} className="drag-grip" />
                  </button>
                ))}
              </section>
            )
          );
        })}
        {!filteredIds.length && (
          <div className="empty-search">
            No services found.
            <button
              onClick={() => {
                setSearch("");
                setFilter("All services");
                setManagementFilter("all");
              }}
            >
              Clear filters
            </button>
          </div>
        )}
      </div>
      <p className="panel-tip">
        Drag a service onto the canvas, or click to place it.
      </p>
      <button className="workspace-template-link" onClick={onTemplates}>
        <LayoutGrid size={15} />
        Starter templates
        <ArrowUpRight size={13} />
      </button>
    </div>
  );
}
