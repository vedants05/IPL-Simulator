"use client";
import { formatDateKeysInText } from "@/lib/logic/displayDate";
import { storageKey, syncCommercialOffice, executeCommand, loadBusiness, saveBusiness, subscribeBusiness, type BusinessContext, type BusinessState, type Command } from "@/lib/logic/commercial/engine";
import type { Player } from "@/lib/types";
import { Settings2, Wallet } from "lucide-react";
import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Office from "./pages/Office";
import { names, Panel, Modal, type PageProps } from "./shared/CommercialUI";

const DelegationPanel = dynamic(() => import("./pages/DelegationPanel"));
const Finance = dynamic(() => import("./pages/Finance"));
const Matchday = dynamic(() => import("./pages/Matchday"));
const Operations = dynamic(() => import("./pages/Operations"));
const Partnerships = dynamic(() => import("./pages/Partnerships"));
const Retail = dynamic(() => import("./pages/Retail"));

export interface CommercialMainPageProps {
    saveId: string;
    teamId: string;
    season: number;
    context: BusinessContext;
    stadiumName?: string;
    squadPlayers?: Player[];
    onNavigateToSupporters?: () => void;
    activeSubTab?: string;
    onSelectSubTab?: (tab: string) => void;
}
export default function CommercialMainPage(props: CommercialMainPageProps) {
    const { context } = props;
    const { date: currentDate, capacity } = context;
    const key = `${props.saveId}:${props.teamId}:${props.season}`;
    const [s, setState] = useState<BusinessState | null>(null), [error, setError] = useState(""), [notice, setNotice] = useState(""), [source, setSource] = useState<string | undefined>(), [delegating, setDelegating] = useState(false);
    const [information, setInformation] = useState(false);
    const aliases: Record<string, string> = { ticketing: "matchday", hospitality: "matchday", matchdayops: "matchday", sponsorships: "partnerships", merchandising: "retail", marketing: "retail", facilities: "operations", broadcast: "finance", operatingcosts: "finance" };
    const page = aliases[props.activeSubTab ?? ""] ?? props.activeSubTab ?? "overview";
    useEffect(() => {
        const reload = () => {
            try {
                setState(loadBusiness(props.saveId, props.teamId, props.season, capacity, props.squadPlayers, currentDate));
                setError("");
            }
            catch (e) {
                setError(e instanceof Error ? e.message : "Commercial data could not be loaded.");
            }
        };
        try {
            const next = syncCommercialOffice(props.saveId, props.teamId, props.season, context, props.squadPlayers);
            setState(next);
            setError("");
        }
        catch (e) {
            setError(e instanceof Error ? e.message : "Commercial data could not be saved.");
        }
        const unsub = subscribeBusiness(reload);
        const onStorage = (event: StorageEvent) => {
            if (!event.key || event.key === storageKey(props.saveId, props.teamId, props.season)) reload();
        };
        window.addEventListener("storage", onStorage);
        return () => { unsub(); window.removeEventListener("storage", onStorage); };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [key, context, props.squadPlayers]);
    const navigate = (target: string, id?: string) => { setSource(id); props.onSelectSubTab?.(target); };
    const send = (cmd: Command) => {
        if (!s)
            return false;
        try {
            const latest = loadBusiness(props.saveId, props.teamId, props.season, capacity, props.squadPlayers, currentDate);
            const result = executeCommand(latest, cmd, context, s.experience.revision);
            if (!result.ok) {
                setNotice(result.message);
                setState(latest);
                return false;
            }
            saveBusiness(props.saveId, result.state, latest.experience.revision);
            setState(result.state);
            setNotice("");
            return true;
        }
        catch (e) {
            setNotice(e instanceof Error ? e.message : "The decision could not be saved; try again.");
            return false;
        }
    };
    const sendMany = (commands: Command[]) => {
        if (!s || !commands.length) return false;
        try {
            const latest = loadBusiness(props.saveId, props.teamId, props.season, capacity, props.squadPlayers, currentDate);
            if (latest.experience.revision !== s.experience.revision) {
                setNotice("The business changed while you were editing. Refresh the preview and try again.");
                setState(latest);
                return false;
            }
            let next = latest;
            for (const command of commands) {
                const result = executeCommand(next, command, context, next.experience.revision);
                if (!result.ok) { setNotice(result.message); return false; }
                next = result.state;
            }
            saveBusiness(props.saveId, next, latest.experience.revision);
            setState(next);
            setNotice("");
            return true;
        } catch (e) {
            setNotice(e instanceof Error ? e.message : "The decision could not be saved; try again.");
            return false;
        }
    };
    if (!s)
        return <div className="commercial-experience"><Panel title={error ? "Commercial save needs attention" : "Loading commercial office"}><p role="alert">{error || "Preparing your business records…"}</p>{error && <p>Existing data has been retained. Reload the career to retry.</p>}</Panel></div>;
    const p: PageProps = { s, context, send, sendMany, navigate, draftId: `${key}:${page}`, source };
    return <div className="commercial-experience"><header className="commercial-heading"><div><Wallet size={18}/><div><small>{props.stadiumName ?? "Home stadium"} · Season {props.season}</small><h2>{names[page] ?? "Commercial office"}</h2></div></div><div className="commercial-heading-actions">{s.experience.migration && <button onClick={() => setInformation(true)}>Save history</button>}<button aria-expanded={delegating} onClick={() => setDelegating(true)}><Settings2 size={12}/>Delegation</button></div></header>{notice && <p className="commercial-error" role="alert">{formatDateKeysInText(notice)}</p>}{error && <p className="commercial-error" role="alert">{error}</p>}<div className="commercial-workspace" key={`${key}:${page}`}>{page === "overview" ? <Office {...p}/> : page === "matchday" ? <Matchday {...p}/> : page === "partnerships" ? <Partnerships {...p}/> : page === "retail" ? <Retail {...p}/> : page === "operations" ? <Operations {...p}/> : <Finance {...p}/>}</div>{delegating && <Modal title="Commercial preferences" onClose={() => setDelegating(false)}><DelegationPanel {...p}/></Modal>}{information && <Modal title="Previous commercial records" onClose={() => setInformation(false)}><p>{s.experience.migration}</p></Modal>}</div>;
}
