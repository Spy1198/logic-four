// The gate page: every gate with its symbol and truth table.
// The tables are calculated with the same functions the game uses.

import { GATES, allSettings } from "./circuits.js";
import { INPUT_NAMES, singleGateSvg } from "./draw.js";

const EXPLANATIONS = {
  AND: "1 only if both inputs are 1.",
  OR: "1 if at least one input is 1.",
  NOT: "Flips its one input.",
  NAND: "The opposite of AND. 0 only if both inputs are 1.",
  NOR: "The opposite of OR. 1 only if both inputs are 0.",
  XOR: "1 if the inputs are different.",
  XNOR: "The opposite of XOR. 1 if the inputs are the same.",
};

function truthTable(type) {
  const gate = GATES[type];
  const inputCount = gate.length; // how many inputs the function takes
  const names = INPUT_NAMES.slice(0, inputCount);
  const head = [...names, "OUT"].map((name) => `<th scope="col">${name}</th>`).join("");
  const rows = allSettings(inputCount).map((setting) => {
    const output = gate(...setting);
    const cells = setting.map((bit) => `<td>${bit}</td>`).join("");
    return `<tr>${cells}<td class="out-${output}">${output}</td></tr>`;
  }).join("");
  return `<table><thead><tr>${head}</tr></thead><tbody>${rows}</tbody></table>`;
}

document.getElementById("gate-list").innerHTML = Object.keys(GATES).map((type) => `
  <section class="gate-card">
    <h2>${type}</h2>
    <p>${EXPLANATIONS[type]}</p>
    ${singleGateSvg(type)}
    ${truthTable(type)}
  </section>`).join("");
