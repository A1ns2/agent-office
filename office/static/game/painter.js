// Runs in the background and paints surfaces one by one.
import { paint } from "./patterns.js";

onmessage = ({ data }) => {
  const result = paint(data);
  postMessage(result, [result.color.buffer, result.normal.buffer, result.rough.buffer]);
};
