"use client"

import React, { useEffect, useMemo, useState } from "react";
import styles from "./todo.module.css";

type Priority = "low" | "medium" | "high";
type Subtask = { id: string; text: string; done: boolean };
type Todo = {
  id: string;
  title: string;
  notes?: string;
  done: boolean;
  priority: Priority;
  due?: string; // ISO date
  subtasks: Subtask[];
  createdAt: string;
};

const STORAGE_KEY = "my-todos-v1";

function uid(prefix = "") {
  return prefix + Math.random().toString(36).slice(2, 9);
}

function escapeHtml(str: string) {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}

// Very small markdown-ish renderer for preview (supports bold, italic, `code`, links, line breaks, lists)
function renderMarkdown(md = "") {
  const escaped = escapeHtml(md);
  let html = escaped
    .replace(/```([\s\S]*?)```/g, (_, c) => `<pre><code>${c}</code></pre>`)
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/\*([^*]+)\*/g, "<em>$1</em>")
    .replace(/(^|\n)\-\s+([^\n]+)/g, (_, p, item) => `${p}<li>${item}</li>`);
  // wrap list items
  if (html.includes("<li>")) html = html.replace(/(<li>[\s\S]*<\/li>)/g, (m) => `<ul>${m}</ul>`);
  // links
  html = html.replace(/\[([^\]]+)\]\(([^)]+)\)/g, "<a href='$2' target='_blank' rel='noreferrer'>$1</a>");
  // paragraphs / line breaks
  html = html.replace(/\n/g, "<br />");
  return html;
}

export default function TodoApp() {
  // Start with an empty array on first render so server and client markup match.
  const [todos, setTodos] = useState<Todo[]>([]);

  // Load from localStorage on mount (client-only) and avoid writing back immediately.
  const isInitialMount = React.useRef(true);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Todo[];
        // schedule state update asynchronously to avoid cascading renders in effect
        setTimeout(() => setTodos(parsed), 0);
      }
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (isInitialMount.current) {
      isInitialMount.current = false;
      return;
    }
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(todos));
    } catch {
      // ignore
    }
  }, [todos]);

  const [title, setTitle] = useState("");
  const [notes, setNotes] = useState("");
  const [priority, setPriority] = useState<Priority>("medium");
  const [due, setDue] = useState<string | undefined>(undefined);
  const [filter, setFilter] = useState<"all" | "active" | "done">("all");
  const [sortBy, setSortBy] = useState<"created" | "due" | "priority">("created");

  function addTodo() {
    if (!title.trim()) return;
    const t: Todo = {
      id: uid("t_"),
      title: title.trim(),
      notes: notes.trim(),
      done: false,
      priority,
      due: due || undefined,
      subtasks: [],
      createdAt: new Date().toISOString(),
    };
    setTodos((s) => [t, ...s]);
    setTitle("");
    setNotes("");
    setPriority("medium");
    setDue(undefined);
  }

  function toggleDone(id: string) {
    setTodos((s) => s.map((t) => (t.id === id ? { ...t, done: !t.done } : t)));
  }

  function deleteTodo(id: string) {
    setTodos((s) => s.filter((t) => t.id !== id));
  }

  function addSubtask(todoId: string, text: string) {
    setTodos((s) =>
      s.map((t) =>
        t.id === todoId
          ? { ...t, subtasks: [...t.subtasks, { id: uid("st_"), text, done: false }] }
          : t
      )
    );
  }

  function toggleSubtask(todoId: string, subId: string) {
    setTodos((s) =>
      s.map((t) =>
        t.id === todoId
          ? { ...t, subtasks: t.subtasks.map((st) => (st.id === subId ? { ...st, done: !st.done } : st)) }
          : t
      )
    );
  }

  function updateTodoField(id: string, patch: Partial<Todo>) {
    setTodos((s) => s.map((t) => (t.id === id ? { ...t, ...patch } : t)));
  }

  // simple drag-and-drop reordering using HTML5 drag events
  const dragIdRef = React.useRef<string | null>(null);

  function onDragStart(e: React.DragEvent, id: string) {
    dragIdRef.current = id;
    e.dataTransfer.effectAllowed = "move";
  }

  function onDrop(e: React.DragEvent, id: string) {
    e.preventDefault();
    const from = dragIdRef.current;
    if (!from || from === id) return;
    setTodos((s) => {
      const arr = [...s];
      const iFrom = arr.findIndex((x) => x.id === from);
      const iTo = arr.findIndex((x) => x.id === id);
      if (iFrom === -1 || iTo === -1) return s;
      const [item] = arr.splice(iFrom, 1);
      arr.splice(iTo, 0, item);
      return arr;
    });
    dragIdRef.current = null;
  }

  const visible = useMemo(() => {
    let out = todos.slice();
    if (filter === "active") out = out.filter((t) => !t.done);
    if (filter === "done") out = out.filter((t) => t.done);
    if (sortBy === "due") {
      out.sort((a, b) => (a.due || "") < (b.due || "") ? -1 : 1);
    } else if (sortBy === "priority") {
      const score = (p: Priority) => (p === "high" ? 0 : p === "medium" ? 1 : 2);
      out.sort((a, b) => score(a.priority) - score(b.priority));
    } else {
      out.sort((a, b) => (a.createdAt > b.createdAt ? -1 : 1));
    }
    return out;
  }, [todos, filter, sortBy]);

  return (
    <div className={styles.wrapper}>
      <h1 className={styles.title}>To-Do List </h1>

      <section className={styles.inputRow}>
        <input
          className={styles.input}
          placeholder="What needs doing?"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && addTodo()}
        />
  <select aria-label="Priority" title="Priority" value={priority} onChange={(e) => setPriority(e.target.value as Priority)} className={styles.select}>
          <option value="low">Low</option>
          <option value="medium">Medium</option>
          <option value="high">High</option>
        </select>
  <input aria-label="Due date" title="Due date" type="date" value={due || ""} onChange={(e) => setDue(e.target.value || undefined)} className={styles.date} />
        <button className={styles.addBtn} onClick={addTodo}>Add</button>
      </section>

      <section className={styles.controls}>
        <div>
          <label className={styles.filterBtn + (filter === "all" ? ` ${styles.active}` : "")} onClick={() => setFilter("all")}>All</label>
          <label className={styles.filterBtn + (filter === "active" ? ` ${styles.active}` : "")} onClick={() => setFilter("active")}>Active</label>
          <label className={styles.filterBtn + (filter === "done" ? ` ${styles.active}` : "")} onClick={() => setFilter("done")}>Done</label>
        </div>
        <div>
          <label>Sort:</label>
          <select aria-label="Sort by" title="Sort by" value={sortBy} onChange={(e) => setSortBy(e.target.value as "created" | "due" | "priority")} className={styles.selectSmall}>
            <option value="created">Newest</option>
            <option value="due">Due date</option>
            <option value="priority">Priority</option>
          </select>
        </div>
      </section>

      <ul className={styles.list}>
        {visible.map((t) => (
          <li
            key={t.id}
            className={styles.todo + (t.done ? ` ${styles.done}` : "")}
            draggable
            onDragStart={(e) => onDragStart(e, t.id)}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => onDrop(e, t.id)}
          >
            <div className={styles.rowTop}>
              <div className={styles.leftGroup}>
                <input aria-label={`Mark ${t.title} done`} type="checkbox" checked={t.done} onChange={() => toggleDone(t.id)} />
                <div className={styles.meta}>
                  <div className={styles.titleRow}>
                    <strong>{t.title}</strong>
                    <span className={styles.priority + " " + styles[t.priority]}>{t.priority}</span>
                  </div>
                  <div className={styles.submeta}>
                    {t.due ? <span>Due: {t.due}</span> : <span className={styles.muted}>No due</span>}
                  </div>
                </div>
              </div>
              <div className={styles.actions}>
                <button className={styles.btn} onClick={() => updateTodoField(t.id, { done: !t.done })}>{t.done ? "Undo" : "Done"}</button>
                <button className={styles.btn} onClick={() => deleteTodo(t.id)}>Delete</button>
              </div>
            </div>

            {t.notes ? (
              <div className={styles.notes} dangerouslySetInnerHTML={{ __html: renderMarkdown(t.notes) }} />
            ) : null}

            <div className={styles.subtasksArea}>
              <SubtaskList todo={t} onAdd={(text) => addSubtask(t.id, text)} onToggle={(sid) => toggleSubtask(t.id, sid)} />
            </div>
          </li>
        ))}
      </ul>

      <div className={styles.footer}>You have {todos.filter((x) => !x.done).length} pending tasks.</div>
    </div>
  );
}

function SubtaskList({
  todo,
  onAdd,
  onToggle,
}: {
  todo: Todo;
  onAdd: (text: string) => void;
  onToggle: (id: string) => void;
}) {
  const [text, setText] = useState("");
  return (
    <div>
      <div className={styles.subtasksList}>
        {todo.subtasks.map((st) => (
          <label key={st.id} className={styles.subtask}>
            <input aria-label={`Subtask ${st.text}`} type="checkbox" checked={st.done} onChange={() => onToggle(st.id)} />
            <span className={st.done ? styles.subtaskDone : undefined}>{st.text}</span>
          </label>
        ))}
      </div>
      <div className={styles.subtaskInputRow}>
        <input className={styles.inputSmall} placeholder="Add subtask" value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === "Enter" && (onAdd(text), setText(""))} />
        <button className={styles.btnSmall} onClick={() => { if (text.trim()) { onAdd(text.trim()); setText(""); } }}>Add</button>
      </div>
    </div>
  );
}
