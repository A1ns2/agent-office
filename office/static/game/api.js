// Talks to the server of the game.

async function read(response) {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.problem || "Something went wrong. Try again.");
  return data;
}

async function ask(address, options) {
  let response;
  try {
    response = await fetch(address, options);
  } catch {
    throw new Error("The office does not answer. Check that the app is still running.");
  }
  return read(response);
}

export const getStaff = () => ask("/api/staff");
export const getBusy = () => ask("/api/busy");
export const getModel = () => ask("/api/model");
export const giveTask = (form) => ask("/api/tasks", { method: "POST", body: form });
const meeting = (id) => `/api/meetings/${encodeURIComponent(id)}`;
const post = (address, fields) => {
  const body = new FormData();
  for (const [name, value] of Object.entries(fields)) body.set(name, value);
  return ask(address, { method: "POST", body });
};
export const callMeeting = (idea, who, place) => post("/api/meetings", { idea, who: who.join(","), place });
export const listen = (id, after) => ask(`${meeting(id)}?after=${after}`);
export const answer = (id, text, to) => post(`${meeting(id)}/answer`, { text, to });
export const closeMeeting = (id, minutes = true) => post(`${meeting(id)}/close`, { minutes: minutes ? "yes" : "no" });
export const openDesk = (slug) => ask(`/api/desk/${encodeURIComponent(slug)}`);
export const getMemory = () => ask("/api/memory");
export const forget = (what) => post("/api/memory/forget", what);
export const getEpisode = () => ask("/api/radio");
export const getTask = (id, after) => ask(`/api/tasks/${encodeURIComponent(id)}?after=${after}`);
