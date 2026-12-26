import { useEffect, useState } from "react";
import { request } from "../../shared/api/index.ts";
import { lang } from "../../shared/lib/index.js";
import { Button, Modal } from "../../shared/ui/index.js";

type Note = { id: number | string; title: string; text: string };
type Scene = { id: string; name: string; notes: Note[] };
type Campaign = { slug: string; name: string; description?: string; completed: boolean; notes: Note[] };
type Summary = { name: string; fileName: string };
type Session = Summary & { _revision: string; data: { scenes: Scene[]; notes: Note[] } };
const t = (en: string, ua: string) => lang.getLanguage() === "uk" ? ua : en;
const enc = encodeURIComponent;
async function api<T>(path = "", method = "GET", value?: unknown) {
	return await request<T>("/coc7/campaigns" + path, {
		method, headers: { "X-PRM-System": "coc7" },
		body: method === "GET" ? undefined : JSON.stringify(value ?? {}),
	}) as T;
}

function Notes({ items, change }: { items: Note[]; change: (next: Note[]) => void }) {
	return <div className="CoC__notes">
		{items.map(note => {
			const patch = (fields: Partial<Note>) => change(items.map(n => n === note ? {...n,...fields} : n));
			return <div key={note.id} className="CoC__note">
				<div className="CoC__bar">
					<input className="Input" value={note.title} placeholder={lang.t("Title")} aria-label={lang.t("Title")} onChange={e => patch({title:e.target.value})} />
					<Button type="button" icon="trash" variant="ghost" title={lang.t("Delete")} onClick={() => {
						if (confirm(t("Remove note?", "Прибрати нотатку?"))) change(items.filter(n => n !== note));
					}} />
				</div>
				<textarea className="Input" placeholder={lang.t("Notes")} aria-label={lang.t("Notes")} value={note.text} onChange={e => patch({text:e.target.value})} />
			</div>;
		})}
		<Button type="button" variant="ghost" icon="plus" onClick={() => change([...items,{id:crypto.randomUUID(),title:"",text:""}])}>{lang.t("Add note")}</Button>
	</div>;
}

export function useCocCampaigns() {
	const [list, setList] = useState<Campaign[]>([]);
	const [campaign, setCampaign] = useState<Campaign>();
	const [sessions, setSessions] = useState<Summary[]>([]);
	const [session, setSession] = useState<Session>();
	const [dirty, mark] = useState(false);
	const [busy, lock] = useState(false);
	const [error, fail] = useState("");
	const [creating, create] = useState<"campaign" | "session">();
	const [name, rename] = useState("");
	const root = campaign ? "/" + enc(campaign.slug) : "";
	const folder = root + "/sessions";
	const path = session ? folder + "/" + enc(session.fileName) : root;
	useEffect(() => {
		let active = true;
		api<Campaign[]>().then(rows => { if (active) setList(rows); }).catch(e => { if (active) fail(String(e)); });
		return () => { active = false; };
	}, []);
	useEffect(() => {
		if (!dirty) return;
		const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = true; };
		window.addEventListener("beforeunload",warn);
		return () => window.removeEventListener("beforeunload",warn);
	},[dirty]);

	function canLeave() {
		return !busy && (!dirty || confirm(t("Discard unsaved changes?", "Відкинути незбережені зміни?")));
	}
	function reset() {
		setCampaign(undefined); setSession(undefined); setSessions([]); mark(false); fail("");
	}
	async function run(task: () => Promise<void>) {
		if (busy) return;
		lock(true); fail("");
		try { await task(); } catch (e) { fail(e instanceof Error ? e.message : String(e)); }
		finally { lock(false); }
	}
	function open(row: Campaign) {
		if (!canLeave()) return;
		void run(async () => {
			const rows = await api<Summary[]>("/" + enc(row.slug) + "/sessions");
			setCampaign(row); setSessions(rows); setSession(undefined); mark(false);
		});
	}
	function begin(kind: "campaign" | "session") {
		if (!canLeave()) return;
		rename(""); fail(""); create(kind);
	}
	function saveNew() {
		if (!name.trim()) return;
		void run(async () => {
			if (creating === "campaign") {
				const next = await api<Campaign>("","POST",{name});
				setList([next,...list]); setCampaign(next); setSession(undefined); setSessions([]);
			} else {
				const next = await api<Session>(folder,"POST",{name});
				setCampaign(list.find(row => row.slug === campaign?.slug));
				setSessions([...sessions,next]); setSession(next);
			}
			mark(false); create(undefined);
		});
	}
	function save() {
		void run(async () => {
			if (session) {
				const next = await api<Session>(path,"PATCH",session);
				setSessions(sessions.map(row => row.fileName === session.fileName ? next : row));
				setSession(next);
			} else if (campaign) {
				const next = await api<Campaign>(path,"PATCH",{...campaign,description:campaign.description ?? ""});
				setList(list.map(row => row.slug === campaign.slug ? next : row)); setCampaign(next);
			}
			mark(false);
		});
	}
	function remove() {
		if (!campaign || !confirm(t("Permanently delete", "Видалити назавжди") + " “" + (session ?? campaign).name + "”" + (session ? "?" : t(" and all sessions?", " і всі сесії?")))) return;
		void run(async () => {
			await api(path,"DELETE");
			if (session) {
				setSessions(sessions.filter(row => row.fileName !== session.fileName)); setSession(undefined); mark(false);
			} else {
				setList(list.filter(row => row.slug !== campaign.slug)); reset();
			}
		});
	}
	function editData(fields: Partial<Session["data"]>) {
		if (session) { setSession({...session,data:{...session.data,...fields}}); mark(true); }
	}
	function back() {
		if (!canLeave()) return;
		if (session) { setSession(undefined); mark(false); fail(""); } else reset();
	}
	const newTitle = creating === "campaign" ? lang.t("New campaign") : lang.t("New session");
	const dialog = creating && <Modal title={newTitle} type="confirm" showFooter={false} onCancel={() => { if (!busy) create(undefined); }} onConfirm={saveNew}>
		<form className="CoC__notes" onSubmit={e => {e.preventDefault(); saveNew();}}>
			<input className="Input" required autoFocus placeholder={lang.t("Name")} aria-label={lang.t("Name")} maxLength={120} value={name} onChange={e => rename(e.target.value)} />
			{error && <p role="alert">{error}</p>}
			<Button type="submit" onClick={saveNew} disabled={busy || !name.trim()} variant="primary">{lang.t("Create")}</Button>
		</form>
	</Modal>;
	const view = campaign && <section className="Panel CoC">
		<header className="Panel__header"><Button icon="back" variant="ghost" title={lang.t("Back")} onClick={back} />
			<h2>{session ? campaign.name + " / " + session.name : campaign.name}</h2>
			<Button variant="primary" disabled={busy || !dirty || !(session ?? campaign).name.trim()} onClick={save}>{lang.t("Save")}{dirty ? " *" : ""}</Button>
		</header>
		<div className="CoC__body">
			{error && <p role="alert">{error}</p>}
			<fieldset className="CoC__form" disabled={busy}>
				<div className="CoC__bar"><input className="Input" aria-label={lang.t("Name")} maxLength={120} value={(session ?? campaign).name} onChange={e => {
					const name = e.target.value; mark(true);
					if (session) setSession({...session,name}); else setCampaign({...campaign,name});
				}} /><Button icon="trash" variant="ghost" title={lang.t("Delete")} onClick={remove} /></div>
				{session ? <>
					<h3>{lang.t("Notes")}</h3>
					<Notes items={session.data.notes ?? []} change={notes => editData({notes})} />
					<h3>{lang.t("Scenes")}</h3>
					{(session.data.scenes ?? []).map(scene => {
						const scenes = session.data.scenes;
						const update = (fields: Partial<Scene>) => editData({scenes:scenes.map(s => s === scene ? {...s,...fields} : s)});
						return <article className="CoC__card" key={scene.id}>
							<div className="CoC__bar"><input className="Input" placeholder={lang.t("Scene")} aria-label={lang.t("Scene")} value={scene.name} onChange={e => update({name:e.target.value})} />
							<Button icon="trash" variant="ghost" title={lang.t("Delete")} onClick={() => {
								if (confirm(t("Remove scene and its notes?", "Прибрати сцену та її нотатки?"))) editData({scenes:scenes.filter(s => s !== scene)});
							}} /></div>
							<Notes items={scene.notes} change={notes => update({notes})} />
						</article>;
					})}
					<Button icon="plus" onClick={() => editData({scenes:[...(session.data.scenes ?? []),{id:crypto.randomUUID(),name:"",notes:[]}]})}>{lang.t("Add scene")}</Button>
				</> : <>
					<textarea className="Input" placeholder={lang.t("Description")} aria-label={lang.t("Description")} value={campaign.description ?? ""} onChange={e => {mark(true);setCampaign({...campaign,description:e.target.value});}} />
					<label><input type="checkbox" checked={campaign.completed} onChange={() => {mark(true);setCampaign({...campaign,completed:!campaign.completed});}} /> {lang.t("Completed")}</label>
					<h3>{lang.t("Sessions")}</h3>
					{sessions.map(row => <Button key={row.fileName} icon="book" variant="ghost" onClick={() => {
						if (!canLeave()) return;
						void run(async () => {
							const saved = await api<Session>(folder + "/" + enc(row.fileName));
							setCampaign(list.find(item => item.slug === campaign.slug)); setSession(saved); mark(false);
						});
					}}>{row.name}</Button>)}
					<Button icon="plus" variant="create" onClick={() => begin("session")}>{lang.t("New session")}</Button>
					<h3>{lang.t("Notes")}</h3>
					<Notes items={campaign.notes ?? []} change={notes => {mark(true);setCampaign({...campaign,notes});}} />
				</>}
			</fieldset>
		</div>
	</section>;
	return {list, campaign, open, view, dialog, error, reset, canLeave, createCampaign: () => begin("campaign")};
}
