import {
  ArrowUpRight,
  Check,
  GripVertical,
  LayoutGrid,
  Plus,
  Search,
} from "lucide-react";
import { useState } from "react";
import type { Management } from "../../config/catalog";
import { managementGuidance, managementLabels } from "../../config/catalog";
import { categories, serviceSubtitle } from "../../config/service-library";
import { Filter, serviceDragType } from "../../config/values";
import type { ServiceId } from "../../models/model";
import { serviceIds, services } from "../../models/model";
import { useWorkspace } from "../../store/workspace-store";
import RichSelect from "../shared/RichSelect";
import ManagementBadge from "./ManagementBadge";
import { managementFilters, providerFilters } from "./service-choices";
import { ServiceIcon } from "./ServiceIcon";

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
  const [filter, setFilter] = useState<string>(Filter.allProviders);
  const [managementFilter, setManagementFilter] = useState<
    Management | typeof Filter.all
  >(Filter.all);
  const filteredIds = serviceIds.filter(
    (id) =>
      `${services[id].name} ${services[id].provider} ${services[id].category} ${managementLabels[services[id].management]}`
        .toLowerCase()
        .includes(search.toLowerCase()) &&
      (filter === Filter.allProviders || services[id].provider === filter) &&
      (managementFilter === Filter.all ||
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
          options={providerFilters}
        />
        <RichSelect
          label="Filter operating model"
          value={managementFilter}
          onChange={(value) =>
            setManagementFilter(value as Management | typeof Filter.all)
          }
          options={managementFilters}
        />
        {managementFilter !== Filter.all && (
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
                      e.dataTransfer.setData(serviceDragType, id);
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
                setFilter(Filter.allProviders);
                setManagementFilter(Filter.all);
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
