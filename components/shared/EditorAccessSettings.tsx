"use client";
import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Activity, Eye, EyeOff, ImagePlus, Images, Trophy, UserRound } from "lucide-react";
import EmptyTrophyCabinet from "@/components/club/EmptyTrophyCabinet";
import { playerProfilePageHref } from "@/components/player/PlayerProfilePresentation";
import { PLAYER_PROFILE_PREVIEW_ID } from "@/components/player/playerProfilePreview";
import { getHomeStadium, HOME_STADIUMS } from "@/lib/data/pitchCurator";
import { enableEditor, lockEditor, unlockEditor, useEditorAccess } from "@/lib/store/editorAccessStore";
import { setDeveloperToolsEnabled } from "@/lib/logic/developerTools";

const PitchTypeGallery = dynamic(() => import("@/components/club/PitchTypeGallery"));
const DeveloperActivityTracker = dynamic(() => import("@/components/shared/DeveloperActivityTracker"));
const PhotographyStudio = dynamic(() => import("./PhotographyStudio"));
const DeveloperFaceCreation = dynamic(() => import("@/components/shared/DeveloperFaceCreation"));

export default function EditorAccessSettings({ teamId, currentDate, onNavigate }: { teamId: string; currentDate: string; onNavigate?: () => void }) {
  const router = useRouter();
  const { enabled, configured, granted } = useEditorAccess();
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [developerUnlocked, setDeveloperUnlocked] = useState(false);
  const [developerEnabled, setDeveloperEnabled] = useState(false);
  const [developerPanel, setDeveloperPanel] = useState<"tools" | "pitch-gallery" | "activity" | "empty-cabinet" | "face-creation" | "face-photo" | "studio" | null>(null);
  const showingPitchGallery = developerPanel === "pitch-gallery";
  const showingPhotoImport = developerPanel === "face-photo";
  const showingFaceCreation = showingPhotoImport || developerPanel === "face-creation";
  useEffect(() => {
    try {
      const unlocked = sessionStorage.getItem("ipl-developer-tools-unlocked") === "1";
      setDeveloperUnlocked(unlocked);
      setDeveloperEnabled(unlocked && sessionStorage.getItem("ipl-developer-tools-enabled") === "1");
    } catch { /* Developer tools remain available for this session. */ }
  }, []);
  const submit = async () => {
    if (busy) return;
    if (password === "AshwinEditor") {
      setPassword("");
      setError("");
      setDeveloperUnlocked(true);
      setDeveloperEnabled(true);
      setDeveloperPanel("tools");
      try {
        sessionStorage.setItem("ipl-developer-tools-unlocked", "1");
      } catch { /* Continue without session persistence. */ }
      setDeveloperToolsEnabled(true);
      return;
    }
    setBusy(true);
    setError("");
    const enteredPassword = password;
    setPassword("");
    try {
      if (enabled) await lockEditor();
      else if (granted) await enableEditor();
      else await unlockEditor(enteredPassword);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Could not update editor access.");
    } finally { setBusy(false); }
  };

  return (
    <form className="flex flex-col gap-2 border-t border-border pt-2" onSubmit={(event) => { event.preventDefault(); void submit(); }}>
      <div className="flex items-center justify-between text-[9px] font-bold uppercase tracking-wider">
        <span>In-game editor</span>
        <span className={enabled ? "text-accent" : "text-text-secondary"}>{enabled ? "On" : "Off"}</span>
      </div>
      {(!granted || !developerUnlocked) && (
        <div className="relative">
        <input id="editor-password" aria-label="Editor password" type={showPassword ? "text" : "password"} value={password} maxLength={256}
          onChange={(event) => setPassword(event.target.value)} autoComplete="off" spellCheck={false}
          placeholder="Editor password" disabled={busy}
          className="w-full rounded border border-border bg-bg py-2 pl-2 pr-8 text-[10px] text-text-primary focus:border-accent focus:outline-none" />
        <button type="button" aria-label={showPassword ? "Hide password" : "Show password"} aria-pressed={showPassword} onClick={() => setShowPassword(value => !value)} className="absolute inset-y-0 right-0 flex items-center px-2 text-text-secondary hover:text-text-primary">{showPassword ? <EyeOff size={14}/> : <Eye size={14}/>}</button>
        </div>
      )}
      <button type="submit" disabled={busy || (password !== "AshwinEditor" && (!configured || (!granted && !password)))}
        className="rounded border border-border bg-bg px-2 py-2 text-[9px] font-bold uppercase text-text-primary hover:border-accent disabled:opacity-40">
        {busy ? "Please wait…" : password === "AshwinEditor" ? "Open developer tools" : enabled ? "Turn editor off" : granted ? "Turn editor on" : "Unlock editor"}
      </button>
      {!configured && <p className="text-[9px] text-text-secondary">Editor access is not configured on this server.</p>}
      {granted && <p className="text-[9px] text-text-secondary">Editor unlocked for this browser. Toggle it on or off anytime.</p>}
      {developerUnlocked && <div className="flex flex-col gap-1 border-t border-border pt-2">
        <div className="flex items-center justify-between text-[9px] font-bold uppercase tracking-wider"><span>Developer tools</span><span className={developerEnabled ? "text-accent" : "text-text-secondary"}>{developerEnabled ? "On" : "Off"}</span></div>
        <button type="button" aria-pressed={developerEnabled} onClick={() => {
          const next = !developerEnabled;
          setDeveloperEnabled(next);
          if (!next) setDeveloperPanel(null);
          setDeveloperToolsEnabled(next);
        }} className="rounded border border-border bg-bg px-2 py-2 text-[9px] font-bold uppercase text-text-primary hover:border-accent">Turn developer tools {developerEnabled ? "off" : "on"}</button>
        {developerEnabled && <button type="button" onClick={() => setDeveloperPanel("tools")} className="rounded border border-border bg-bg px-2 py-2 text-[9px] font-bold uppercase text-text-primary hover:border-accent">Open developer tools</button>}
      </div>}
      {error && <p role="alert" className="text-[9px] text-red-500">{error}</p>}
      {developerEnabled && developerPanel && typeof document !== "undefined" && createPortal(<div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/60 p-4" onClick={() => setDeveloperPanel(null)}>
        <section role="dialog" aria-modal="true" aria-labelledby="developer-tools-title" className={`flex w-full flex-col gap-3 rounded-lg border-2 border-border bg-surface p-5 text-text-primary shadow-xl ${developerPanel !== "tools" ? "h-[85dvh] max-w-5xl" : "max-w-md"}`} onClick={event => event.stopPropagation()}>
          <div className="flex shrink-0 flex-wrap items-center justify-between gap-2">
            <h2 id="developer-tools-title" className="font-anton text-xl uppercase">{developerPanel === "studio" ? "Photography Studio" : showingPhotoImport ? "Create from photo" : showingFaceCreation ? "Face creation" : developerPanel === "activity" ? "Activity tracker" : developerPanel === "empty-cabinet" ? "Empty trophy cabinet" : "Developer tools"}</h2>
            <div className="flex items-center gap-2">
              {developerPanel !== "tools" && <button type="button" onClick={() => setDeveloperPanel("tools")} className="rounded border border-border px-2 py-1 text-xs">Back to tools</button>}
              <button type="button" onClick={() => setDeveloperPanel(null)} className="rounded border border-border px-2 py-1 text-xs" aria-label="Close developer tools">Close</button>
            </div>
          </div>
          {developerPanel === "studio" ? <PhotographyStudio /> : showingFaceCreation ? <DeveloperFaceCreation focusPhotoImport={showingPhotoImport} /> : developerPanel === "empty-cabinet" ? <section className="flex h-[200px] w-full max-w-[640px] flex-col border-2 border-border bg-surface p-4 shadow-sm" aria-label="Trophy cabinet preview">
            <div className="flex items-center justify-between gap-2 border-b border-border pb-2"><h3 className="font-anton text-base uppercase text-text-primary">Trophy cabinet</h3><span className="font-space-mono text-[9px] font-bold uppercase text-text-secondary">0 IPL titles</span></div>
            <div className="relative mt-3 flex min-h-0 flex-1 flex-col overflow-hidden rounded-sm border-[6px] border-[#50311f] bg-gradient-to-b from-[#3b302c] via-[#211d22] to-[#342822] px-3 pt-1 shadow-[inset_0_3px_16px_rgba(0,0,0,0.75),0_2px_4px_rgba(0,0,0,0.25)]"><EmptyTrophyCabinet /></div>
          </section> : developerPanel === "activity" ? <DeveloperActivityTracker /> : showingPitchGallery ? (
            <PitchTypeGallery stadium={getHomeStadium(teamId) ?? HOME_STADIUMS[0]} date={currentDate} />
          ) : (
            <>
              <button type="button" onClick={() => setDeveloperPanel("face-creation")} className="flex items-center gap-2 rounded border border-border bg-bg p-3 text-left text-sm font-bold hover:border-accent"><UserRound size={16} aria-hidden="true" /> Face creation</button>
              <button type="button" onClick={() => setDeveloperPanel("studio")} className="flex items-center gap-2 rounded border border-border bg-bg p-3 text-left text-sm font-bold hover:border-accent"><Images size={16} aria-hidden="true" /> Photography Studio</button>
              <button type="button" onClick={() => setDeveloperPanel("face-photo")} className="flex items-center gap-2 rounded border border-border bg-bg p-3 text-left text-sm font-bold hover:border-accent"><ImagePlus size={16} aria-hidden="true" /> Create from photo</button>
              <button type="button" onClick={() => setDeveloperPanel("activity")} className="flex items-center gap-2 rounded border border-border bg-bg p-3 text-left text-sm font-bold hover:border-accent"><Activity size={16} aria-hidden="true" /> Activity tracker</button>
              <button type="button" onClick={() => setDeveloperPanel("empty-cabinet")} className="flex items-center gap-2 rounded border border-border bg-bg p-3 text-left text-sm font-bold hover:border-accent"><Trophy size={16} aria-hidden="true" /> Empty trophy cabinet preview</button>
              <button type="button" onClick={() => setDeveloperPanel("pitch-gallery")} className="flex items-center gap-2 rounded border border-border bg-bg p-3 text-left text-sm font-bold hover:border-accent">
                <Images size={16} aria-hidden="true" /> Pitch gallery
              </button>
              {teamId && <button type="button" onClick={() => {
                const { pathname, search } = window.location;
                const previewPath = `/game/players/${PLAYER_PROFILE_PREVIEW_ID}`;
                const returnTo = pathname === previewPath ? new URLSearchParams(search).get("returnTo") : pathname + search;
                setDeveloperPanel(null);
                onNavigate?.();
                router.push(playerProfilePageHref(PLAYER_PROFILE_PREVIEW_ID, returnTo ?? "/game/overview"));
              }} className="flex items-center gap-2 rounded border border-border bg-bg p-3 text-left text-sm font-bold hover:border-accent">
                <UserRound size={16} aria-hidden="true" /> Test player profile
              </button>}
            </>
          )}
        </section>
      </div>, document.body)}
    </form>
  );
}
