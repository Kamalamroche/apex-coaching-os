import { Icons, useToast } from "@apex/ui";
import { createDemoStore } from "@apex/core";
import { supabase } from "../data/supabase";
import { AuthShell } from "../auth/AuthShell";

/* /start/: the website's "Sign in". Website look (AuthShell): photo left, then pick the coach or client app.
   New coaches join through the same coach button. Demos for anyone just looking. */
export function Launcher() {
  const [toast, say] = useToast();
  const live = !!supabase;
  return (
    <AuthShell foot={<button type="button" onClick={() => { createDemoStore().reset(); say("Demo data reset"); }}>Reset demo data</button>}>
      <span className="au-kick">Welcome</span>
      <h1 className="au-h">Sign in to APEX</h1>
      <p className="au-sub">{live ? "Choose your app. New coaches join with the same button." : "Demo with sample data. Edit Priya's workout as the coach, then open the client app to see the change."}</p>
      <div className="au-pick">
        <a href="/coach/" className="au-role">
          <span className="au-tile" aria-hidden="true"><Icons.clients width={22} height={22} strokeWidth={1.6} /></span>
          <span className="au-role-t"><b>I'm a coach</b><small>Brief, programmes, clients and business</small></span>
          <span className="au-role-go">{live ? "Sign in or join" : "Open"}<Icons.forward width={16} height={16} aria-hidden="true" /></span>
        </a>
        <a href="/client/" className="au-role">
          <span className="au-tile" aria-hidden="true"><Icons.train width={22} height={22} strokeWidth={1.6} /></span>
          <span className="au-role-t"><b>I'm a client</b><small>Today's workout, progress and messages</small></span>
          <span className="au-role-go">{live ? "Sign in" : "Open"}<Icons.forward width={16} height={16} aria-hidden="true" /></span>
        </a>
      </div>
      {live && <>
        <div className="au-or" aria-hidden="true"><span>Or try it first</span></div>
        <div className="au-demos"><a href="/coach/?demo">Coach demo</a><a href="/client/?demo">Client demo</a></div>
      </>}
      {toast}
    </AuthShell>
  );
}
