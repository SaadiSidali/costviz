import { Users } from "lucide-react";
import type { CSSProperties } from "react";
import type { Kind } from "../../models/model";
import { services } from "../../models/model";

export function ServiceIcon({
  kind,
  small = false,
}: {
  kind: Kind;
  small?: boolean;
}) {
  const service = services[kind];
  return (
    <span
      className={`service-icon ${small ? "small" : ""} ${service.icon ? "provider-icon" : ""}`}
      style={
        {
          "--service-color": service.color,
          "--service-tint": service.tint,
        } as CSSProperties
      }
    >
      {service.icon ? (
        <img
          src={`${import.meta.env.BASE_URL}icons/${service.icon}`}
          loading={small ? "lazy" : "eager"}
          alt=""
          aria-hidden="true"
          width={small ? 24 : 32}
          height={small ? 24 : 32}
          draggable={false}
        />
      ) : (
        <Users size={small ? 18 : 24} strokeWidth={1.65} aria-hidden="true" />
      )}
    </span>
  );
}
