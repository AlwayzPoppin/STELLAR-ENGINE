import { createPortal } from 'react-dom';
import { useEffect, useRef, useState } from 'react';
import { openEditor, type Access } from './editorApi';
import { request } from './protocol';

export default function AgentConnections() {
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState('');
  const [access, setAccess] = useState<Access>('Read only');
  const [images, setImages] = useState(false);
  const [camera, setCamera] = useState(false);
  const [control, setControl] = useState(false);
  const [diagnostics, setDiagnostics] = useState(false);
  const [scripts, setScripts] = useState(false);
  const [status, setStatus] = useState('');
  const [log, setLog] = useState<string[]>([]);
  const connection = useRef<() => void>(null);
  const note = (text: string) =>
    setLog((old) => [new Date().toLocaleTimeString() + ' ' + text, ...old.slice(0, 29)]);
  useEffect(() => () => connection.current?.(), []);

  function connect() {
    const match = /^(\d{1,5})\.([a-f0-9]{48})$/.exec(code.trim());
    setCode('');
    if (!match || Number(match[1]) > 65535 || Number(match[1]) < 1024) return note('Invalid pairing code.');
    if (connection.current) return;
    try {
      const socket = new WebSocket('ws://127.0.0.1:' + match[1]);
      let session = '';
      const timer = window.setTimeout(() => disconnect('Pairing timed out.'), 6000);
      function disconnect(reason: string) {
        if (connection.current !== stop) return;
        connection.current = null;
        clearTimeout(timer);
        socket.close();
        editor.close();
        setStatus('');
        setAccess('Read only');
        setScripts(false);
        setControl(false);
        setCamera(false);
        setDiagnostics(false);
        setImages(false);
        note(reason);
      }
      const stop = () => disconnect('Disconnected.');
      socket.onclose = () => disconnect('Connection closed. Request a fresh code.');
      let editor: ReturnType<typeof openEditor>;
      try {
        editor = openEditor(
          access,
          () => disconnect('Project or scene changed.'),
          scripts,
          {
            control: access !== 'Read only' && control,
            diagnostics,
          },
          { images, camera: access !== 'Read only' && camera },
        );
      } catch (error) {
        clearTimeout(timer);
        socket.close();
        throw error;
      }
      connection.current = stop;
      setStatus('Pairing…');
      socket.onopen = () => {
        if (connection.current === stop) socket.send(JSON.stringify({ secret: match[2], info: editor.info }));
      };
      socket.onmessage = async (event) => {
        if (connection.current !== stop) return;
        let id: string | undefined;
        let label = '';
        try {
          const message = JSON.parse(event.data);
          if (!session) {
            if (typeof message.session !== 'string' || !message.session) throw Error('Bad handshake.');
            session = message.session;
            clearTimeout(timer);
            setStatus(String(message.client).slice(0, 48) + ' · ' + access);
            note('Paired with ' + editor.info.project + ' / ' + editor.info.sceneName);
            return;
          }
          const command = request.parse(message);
          id = command.id;
          label = command.tool;
          if (Date.now() > command.expires) throw Error('Request expired.');
          const data = await editor.run(session, command.tool, command.args);
          if (connection.current !== stop) return;
          const detail =
            'object' in data
              ? data.object.name + ' ' + data.object.id
              : 'prefab' in data
                ? data.prefab.name
                : 'deleted' in data
                  ? data.deleted[0] + ' (' + data.deleted.length + ')'
                  : '';
          note(label + ' ' + detail);
          socket.send(JSON.stringify({ id, data }));
        } catch (error) {
          if (connection.current !== stop) return;
          if (!id) return disconnect('Invalid protocol message.');
          const reason = error instanceof Error ? error.message.slice(0, 200) : 'Request rejected.';
          note(label + ' rejected · ' + reason);
          socket.send(JSON.stringify({ id, error: reason }));
        }
      };
    } catch (error) {
      note(error instanceof Error ? error.message : 'Connection failed.');
    }
  }

  return (
    <div className="relative">
      <button
        type="button"
        className={status ? 'text-emerald-300' : 'hover:text-white'}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        Agents
        {status &&
          ' · ' +
            access +
            (scripts ? ' + scripts' : '') +
            (control ? ' + simulation' : '') +
            (images ? ' + images' : '') +
            (camera ? ' + camera' : '')}
      </button>
      {open &&
        createPortal(
          <section
            aria-label="Agent connections"
            className="fixed z-[80] bottom-7 left-2 w-80 max-h-[85vh] overflow-auto p-4 rounded-lg border border-zinc-700 shadow-xl bg-zinc-950 text-zinc-200 text-xs font-sans space-y-3"
          >
            <div className="flex justify-between">
              <strong>Agent connections</strong>
              <button onClick={() => setOpen(false)} aria-label="Close agent panel">
                ✕
              </button>
            </div>
            {status ? (
              <>
                <p className="break-words text-emerald-300">{status}</p>
                {control && <p>Simulation control enabled</p>}
                {diagnostics && <p>Runtime diagnostics shared</p>}
                <button className="text-red-300" onClick={() => connection.current?.()}>
                  Disconnect
                </button>
              </>
            ) : (
              <form
                className="space-y-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  connect();
                }}
              >
                <p>
                  Run pair_editor in your trusted local MCP client. Pairing shares this scene until you
                  disconnect or switch scenes.
                </p>
                <input
                  aria-label="Pairing code"
                  type="password"
                  autoComplete="off"
                  placeholder="One-time pairing code"
                  className="bg-zinc-900 border border-zinc-700 rounded w-full p-2"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                />
                <select
                  aria-label="Agent access"
                  className="w-full bg-zinc-900 p-2"
                  value={access}
                  onChange={(e) => {
                    setAccess(e.target.value as Access);
                    setControl(false);
                    setCamera(false);
                    setScripts(false);
                  }}
                >
                  <option>Read only</option>
                  <option>Edit scene</option>
                  <option>Edit and delete</option>
                </select>
                <label className="flex gap-2 items-start">
                  <input type="checkbox" checked={images} onChange={(e) => setImages(e.target.checked)} />
                  Share viewport images
                </label>
                {access !== 'Read only' && (
                  <label className="flex gap-2 items-start">
                    <input type="checkbox" checked={camera} onChange={(e) => setCamera(e.target.checked)} />
                    Allow editor camera control
                  </label>
                )}
                <label className="flex gap-2 items-start">
                  <input type="checkbox" checked={scripts} onChange={(e) => setScripts(e.target.checked)} />
                  {access === 'Read only' ? 'Share script source' : 'Allow script reading and writing'}
                </label>
                <label className="flex gap-2 items-start">
                  <input
                    type="checkbox"
                    checked={diagnostics}
                    onChange={(e) => setDiagnostics(e.target.checked)}
                  />
                  Share runtime warnings and errors
                </label>
                {access !== 'Read only' && (
                  <label className="flex gap-2 items-start">
                    <input type="checkbox" checked={control} onChange={(e) => setControl(e.target.checked)} />
                    Allow simulation control
                  </label>
                )}
                {control && (
                  <p className="text-amber-300">
                    Starting runs project scripts and events. Stop or disconnect restores the preview.
                    External effects cannot be undone.
                  </p>
                )}
                {diagnostics && (
                  <p className="text-amber-300">Console messages can contain private project data.</p>
                )}
                {scripts && access !== 'Read only' && (
                  <p className="text-amber-300">
                    Review scripts before simulation. With both permissions the agent can write a script and
                    run it by starting simulation.
                  </p>
                )}
                {access !== 'Read only' && (
                  <p className="text-amber-300">
                    Changes may autosave. Undo covers scene edits. Prefabs, quests, events and variables are
                    outside Undo.
                  </p>
                )}
                <button disabled={!code} className="bg-blue-600 disabled:opacity-50 rounded py-1.5 px-3">
                  Pair agent
                </button>
              </form>
            )}
            <ol aria-live="polite" className="max-h-36 overflow-auto text-zinc-400 break-all">
              {log.map((entry, i) => (
                <li key={i}>{entry}</li>
              ))}
            </ol>
          </section>,
          document.body,
        )}
    </div>
  );
}
