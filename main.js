import { initConverter } from './converter.js';

const grammar = {
  "<STORY>": [["<SENTENCE>", "<SENTENCE>", "<SENTENCE>"]],
  "<SENTENCE>": [["<NP>", "<VP>", "."], ["<NP>", "<VP>", "<PP>", "."]],
  "<NP>": [["<DET>", "<ADJ>", "<NOUN>"], ["<DET>", "<NOUN>"], ["<ADJ>", "<NP>"]],
  "<VP>": [["<VERB>", "<NP>"], ["<VERB>", "<ADVERB>"], ["<VERB>"]],
  "<PP>": [["<PREP>", "<NP>"]],
  "<DET>": [["the"], ["a"], ["an"], ["every"], ["some"], ["that"], ["this"], ["my"], ["your"], ["their"]],
  "<NOUN>": [["wizard"], ["potato"], ["dragon"], ["professor"], ["robot"], ["banana"], ["unicorn"], ["galaxy"], ["algorithm"], ["knight"]],
  "<VERB>": [["devoured"], ["launched"], ["confiscated"], ["befriended"], ["yelled at"], ["obliterated"], ["analyzed"], ["chased"], ["summoned"], ["programmed"]],
  "<ADJ>": [["enormous"], ["suspicious"], ["glittery"], ["caffeinated"], ["grumpy"], ["majestic"], ["terrifying"], ["invisible"], ["sentient"], ["fluffy"]],
  "<ADVERB>": [["aggressively"], ["quietly"], ["dramatically"], ["accidentally"], ["relentlessly"], ["sarcastically"], ["swiftly"], ["awkwardly"], ["brilliantly"], ["mysteriously"]],
  "<PREP>": [["inside"], ["on top of"], ["beneath"], ["because of"], ["without"], ["during"], ["towards"], ["across"], ["despite"], ["underneath"]]
};

function isNonTerminal(sym) {
  return sym.startsWith("<") && sym.endsWith(">");
}

// Render the grammar rules into the left panel
function renderGrammar() {
  const container = document.getElementById("grammar-rules-container");
  container.innerHTML = "";

  for (let nt in grammar) {
    const ruleLine = document.createElement("div");
    ruleLine.className = "rule-line";

    const lhs = document.createElement("div");
    lhs.className = "rule-lhs";
    lhs.innerHTML = `<span class="nt">${nt.replace(/</g, "&lt;").replace(/>/g, "&gt;")}</span> <span class="arrow">→</span>`;
    ruleLine.appendChild(lhs);

    const rhsContainer = document.createElement("div");
    rhsContainer.className = "rule-rhs";

    const rulesArray = grammar[nt];
    rulesArray.forEach((rule, idx) => {
      const option = document.createElement("span");
      option.className = "rule-option";

      const parts = rule.map(sym => {
        const cls = isNonTerminal(sym) ? "nt" : "t";
        const text = sym.replace(/</g, "&lt;").replace(/>/g, "&gt;");
        return `<span class="${cls}">${text}</span>`;
      });

      option.innerHTML = parts.join(" ");
      rhsContainer.appendChild(option);

      if (idx < rulesArray.length - 1) {
        const orSpan = document.createElement("span");
        orSpan.className = "rule-or";
        orSpan.textContent = "|";
        rhsContainer.appendChild(orSpan);
      }
    });

    ruleLine.appendChild(rhsContainer);
    container.appendChild(ruleLine);
  }
}

// Generate the first sentence detailed with trace and tree
function generateSentenceDetailed() {
  let rootId = 1;
  const root = { id: rootId++, symbol: "<SENTENCE>", type: "non-terminal", children: [] };
  const trace = [];

  const sententialForm = [root]; // Represents the frontier

  while (true) {
    // Find leftmost non-terminal
    const index = sententialForm.findIndex(n => n.type === "non-terminal");
    
    if (index === -1) {
      // Record final form
      trace.push({
        form: sententialForm.map(n => n.symbol),
        highlightIndex: -1
      });
      break;
    }

    // Record step
    trace.push({
      form: sententialForm.map(n => n.symbol),
      highlightIndex: index
    });

    const node = sententialForm[index];
    const rules = grammar[node.symbol];
    const rule = rules[Math.floor(Math.random() * rules.length)];

    // Create children
    const newNodes = rule.map(sym => ({
      id: rootId++,
      symbol: sym,
      type: isNonTerminal(sym) ? "non-terminal" : "terminal",
      children: []
    }));

    node.children = newNodes;

    // Expand in sentential form
    sententialForm.splice(index, 1, ...newNodes);
  }

  return { root, trace, finalWords: sententialForm.map(n => n.symbol) };
}

// Simple generation for remaining sentences using a recursive expansion function
function generateSentenceSimple() {
  const result = [];
  
  // Recursive expansion function
  function expand(symbol) {
    if (!isNonTerminal(symbol)) {
      result.push(symbol);
      return;
    }
    
    const rules = grammar[symbol];
    const rule = rules[Math.floor(Math.random() * rules.length)];
    
    // Recursively expand each symbol in the chosen rule
    for (const sym of rule) {
      expand(sym);
    }
  }

  // Start the recursive expansion
  expand("<SENTENCE>");
  
  return result;
}

// Format an array of words into a nice sentence
function formatSentence(words) {
  let str = words.join(" ");
  // Remove space before period
  str = str.replace(/ \./g, ".");
  // Capitalize first letter
  if (str.length > 0) {
    str = str.charAt(0).toUpperCase() + str.slice(1);
  }
  return str;
}

// Render the step-by-step derivation trace
function renderTrace(trace) {
  const container = document.getElementById("derivation-trace-container");
  container.innerHTML = "";

  trace.forEach(step => {
    const div = document.createElement("div");
    div.className = "trace-step";

    const content = step.form.map((sym, idx) => {
      const cls = isNonTerminal(sym) ? "nt" : "t";
      const text = sym.replace(/</g, "&lt;").replace(/>/g, "&gt;");
      if (idx === step.highlightIndex) {
        return `<span class="${cls} highlight-nt">${text}</span>`;
      } else {
        return `<span class="${cls}">${text}</span>`;
      }
    }).join(" ");

    div.innerHTML = content;
    container.appendChild(div);
  });
}

// Render SVG Tree
function renderTree(root) {
  const container = document.getElementById("tree-container");
  container.innerHTML = "";

  let leafX = 0;
  const leafSpacing = 110; // Spacing for leaf nodes
  const levelHeight = 80;  // Spacing between levels

  // Pass 1: compute initial coordinates (post-order to gather leaf widths)
  function computeLayout(node, depth) {
    if (!node.children || node.children.length === 0) {
      node.x = leafX;
      node.y = depth * levelHeight;
      leafX += leafSpacing;
      return;
    }

    let firstX = -1;
    let lastX = -1;

    for (let child of node.children) {
      computeLayout(child, depth + 1);
      if (firstX === -1) firstX = child.x;
      lastX = child.x;
    }

    // Center parent over children
    node.x = (firstX + lastX) / 2;
    node.y = depth * levelHeight;
  }

  computeLayout(root, 1);

  function getDepth(node) {
    if (!node.children || node.children.length === 0) return 1;
    return 1 + Math.max(...node.children.map(getDepth));
  }
  const maxDepth = getDepth(root);

  // Setup SVG Dimensions
  let width = Math.max(leafX, container.clientWidth || 800);
  const height = (maxDepth + 1) * levelHeight;

  // Center tree horizontally if it fits within bounds
  let xOffset = 0;
  if (leafX < width) {
    xOffset = (width - leafX) / 2 + (leafSpacing / 2);
  } else {
    width = leafX + leafSpacing; // Give padding
    xOffset = leafSpacing / 2;
  }

  // Pass 2: Translate nodes
  function translate(node) {
    node.x += xOffset;
    if (node.children) {
      node.children.forEach(translate);
    }
  }
  translate(root);

  // Create SVG element
  const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  svg.setAttribute("width", width);
  svg.setAttribute("height", height);
  svg.style.overflow = "visible";

  const linksGroup = document.createElementNS("http://www.w3.org/2000/svg", "g");
  const nodesGroup = document.createElementNS("http://www.w3.org/2000/svg", "g");

  function drawNode(node) {
    if (node.children && node.children.length > 0) {
      node.children.forEach(child => {
        const line = document.createElementNS("http://www.w3.org/2000/svg", "line");
        line.setAttribute("x1", node.x);
        line.setAttribute("y1", node.y);
        line.setAttribute("x2", child.x);
        line.setAttribute("y2", child.y);
        line.setAttribute("class", "tree-link");
        linksGroup.appendChild(line);
        drawNode(child);
      });
    }

    const g = document.createElementNS("http://www.w3.org/2000/svg", "g");

    if (node.type === "non-terminal") {
      const circle = document.createElementNS("http://www.w3.org/2000/svg", "circle");
      circle.setAttribute("cx", node.x);
      circle.setAttribute("cy", node.y);
      circle.setAttribute("r", 28);
      circle.setAttribute("class", "tree-node-nt");
      g.appendChild(circle);

      const text = document.createElementNS("http://www.w3.org/2000/svg", "text");
      text.setAttribute("x", node.x);
      text.setAttribute("y", node.y);
      text.setAttribute("class", "tree-text-nt");
      text.textContent = node.symbol;
      g.appendChild(text);
    } else {
      // Approximate width to wrap terminal text
      const approxWidth = node.symbol.length * 9 + 24;

      const rect = document.createElementNS("http://www.w3.org/2000/svg", "rect");
      rect.setAttribute("x", node.x - approxWidth / 2);
      rect.setAttribute("y", node.y - 18);
      rect.setAttribute("width", approxWidth);
      rect.setAttribute("height", 36);
      rect.setAttribute("class", "tree-node-t");
      g.appendChild(rect);

      const text = document.createElementNS("http://www.w3.org/2000/svg", "text");
      text.setAttribute("x", node.x);
      text.setAttribute("y", node.y);
      text.setAttribute("class", "tree-text-t");
      text.textContent = node.symbol;
      g.appendChild(text);
    }

    nodesGroup.appendChild(g);
  }

  drawNode(root);
  svg.appendChild(linksGroup);
  svg.appendChild(nodesGroup);
  container.appendChild(svg);
}

// Main sequence wrapper
function generateFullStory() {
  const s1 = generateSentenceDetailed();
  const s2 = generateSentenceSimple();
  const s3 = generateSentenceSimple();

  // Render Story
  const display = document.getElementById("story-display");
  display.innerHTML = "";

  const sentences = [s1.finalWords, s2, s3];
  sentences.forEach((words, idx) => {
    const p = document.createElement("div");
    p.className = "sentence";
    p.textContent = formatSentence(words);
    display.appendChild(p);
  });

  // Render Trace (1st sentence only)
  renderTrace(s1.trace);

  // Render Tree (1st sentence only)
  renderTree(s1.root);
}

// ─── SPA Router ─────────────────────────────────────────────────────────────

let storyInitialized = false;

function navigateTo(pageId) {
  // Hide all pages
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  // Show target page
  const target = document.getElementById('page-' + pageId);
  if (target) target.classList.add('active');

  // Update nav links
  document.querySelectorAll('.nav-link').forEach(l => {
    l.classList.toggle('active', l.dataset.page === pageId);
  });

  // Close mobile menu
  document.getElementById('nav-links').classList.remove('open');

  // Lazy-init story generator on first visit
  if (pageId === 'story-generator' && !storyInitialized) {
    storyInitialized = true;
    renderGrammar();
    generateFullStory();
  }

  window.scrollTo(0, 0);
}

function getPageFromHash() {
  const hash = window.location.hash.replace('#', '') || 'story-generator';
  return hash;
}

function handleRoute() {
  navigateTo(getPageFromHash());
}

// Bind Events
document.getElementById("generate-btn").addEventListener("click", () => {
  const display = document.getElementById("story-display");
  display.innerHTML = "";
  setTimeout(generateFullStory, 50);
});

document.getElementById("theory-toggle").addEventListener("click", function() {
  this.classList.toggle("active");
  const content = document.getElementById("theory-content");
  if (content.style.maxHeight) {
    content.style.maxHeight = null;
  } else {
    content.style.maxHeight = content.scrollHeight + "px";
  }
});

// Hamburger toggle
document.getElementById("nav-hamburger").addEventListener("click", () => {
  document.getElementById("nav-links").classList.toggle("open");
});

// Init on load
document.addEventListener("DOMContentLoaded", () => {
  initConverter();
  handleRoute();
});

window.addEventListener("hashchange", handleRoute);
