import { ArrowDown, ArrowUp, CornerDownLeft, Search, X } from "lucide-react";
import type { ReactNode } from "react";
import { useEffect, useRef, useState } from "react";
import { Key } from "../../config/values";

export type WorkspaceCommand = {
  id: string;
  label: string;
  description: string;
  icon: ReactNode;
  keywords?: string;
  run: () => void;
};
export default function CommandMenu({
  commands,
  onClose,
}: {
  commands: WorkspaceCommand[];
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const results = commands.filter((command) =>
    `${command.label} ${command.description} ${command.keywords ?? ""}`
      .toLowerCase()
      .includes(query.trim().toLowerCase()),
  );
  useEffect(() => {
    dialog.current?.showModal();
    input.current?.focus();
  }, []);
  useEffect(() => {
    document
      .getElementById(`command-${results[active]?.id}`)
      ?.scrollIntoView({ block: "nearest" });
  }, [active, query]);
  function execute(index: number) {
    const command = results[index];
    if (command) {
      onClose();
      command.run();
    }
  }
  return (
    <dialog
      ref={dialog}
      className="command-menu"
      aria-labelledby="command-title"
      onCancel={onClose}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <h2 className="sr-only" id="command-title">
        Quick command
      </h2>
      <div className="command-search">
        <Search size={20} />
        <input
          ref={input}
          role="combobox"
          aria-label="Search services and commands"
          aria-expanded="true"
          aria-autocomplete="list"
          aria-controls="workspace-command-results"
          aria-activedescendant={
            results[active] ? `command-${results[active].id}` : undefined
          }
          placeholder="Add a service, or find a command…"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setActive(0);
          }}
          onKeyDown={(e) => {
            if (e.key === Key.down || e.key === Key.up) {
              e.preventDefault();
              setActive((index) =>
                Math.max(
                  0,
                  Math.min(
                    results.length - 1,
                    index + (e.key === Key.down ? 1 : -1),
                  ),
                ),
              );
            }
            if (e.key === Key.enter) {
              e.preventDefault();
              execute(active);
            }
          }}
        />
        <button aria-label="Close quick command" onClick={onClose}>
          <X size={17} />
        </button>
        <kbd>esc</kbd>
      </div>
      <div
        className="command-list"
        role="listbox"
        id="workspace-command-results"
        aria-label="Services and commands"
      >
        {results.map((command, index) => (
          <button
            type="button"
            role="option"
            aria-selected={index === active}
            id={`command-${command.id}`}
            key={command.id}
            tabIndex={-1}
            className={index === active ? "active" : ""}
            onPointerMove={() => setActive(index)}
            onClick={() => execute(index)}
          >
            <span className="command-icon">{command.icon}</span>
            <span>
              <strong>{command.label}</strong>
              <small>{command.description}</small>
            </span>
            {index === active && (
              <CornerDownLeft size={15} className="command-enter" />
            )}
          </button>
        ))}
      </div>
      {!results.length && (
        <div className="command-empty" role="status">
          No matching commands. Try “storage”, “usage”, or “3D”.
        </div>
      )}
      <footer>
        <span>
          <ArrowUp size={12} />
          <ArrowDown size={12} />
          to navigate
        </span>
        <span>
          <CornerDownLeft size={12} />
          to select
        </span>
        <span>
          <kbd>esc</kbd>to close
        </span>
      </footer>
    </dialog>
  );
}
