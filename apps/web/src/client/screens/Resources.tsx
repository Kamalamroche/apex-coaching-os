import { groupResources, type Resource } from "@apex/core";
import { BackLink } from "@apex/ui";
import { useState } from "react";
import { useAppInfo } from "../../app/AppContext";
import { ResourceBody, ResourceIcon, ResourceStatus, ResourceTopic, resourceTint, resourceMeta, useResources } from "../../app/ResourceParts";
import { useResourceApi } from "../../data/resources";
import { useViewScroll } from "../../app/useViewScroll";
import { PageBanner } from "../../app/PageBanner";

/** Client: guides and links from the coach, by topic. */
export function Resources() {
  const data = useResources(useResourceApi());
  const { coachName } = useAppInfo();
  const [open, setOpen] = useState<Resource | null>(null);
  useViewScroll(open ? open.id : null);
  if (open) return <><BackLink onClick={() => setOpen(null)}>Resources</BackLink><ResourceBody r={open} /></>;
  return (
    <>
      <PageBanner pic="resources" title="Library" caption={`From ${coachName}`} />
      <ResourceStatus data={data} />
      {data.status === "ready" && data.list.length === 0 && <div className="card small">Nothing here yet. {coachName} will add guides and videos for you.</div>}
      {groupResources(data.list).map((g) => (
        <section key={g.category}>
          <ResourceTopic category={g.category} />
          <div className="res-list">
            {g.items.map((r) => (
              <button key={r.id} className="li tn res-card" style={resourceTint(r.category)} onClick={() => setOpen(r)}>
                <ResourceIcon r={r} />
                <div className="grow"><div className="h3">{r.title}</div><div className="tiny">{resourceMeta(r)}{r.clientId ? " · just for you" : ""}</div></div>
                <span className="tiny">›</span>
              </button>
            ))}
          </div>
        </section>
      ))}
    </>
  );
}
