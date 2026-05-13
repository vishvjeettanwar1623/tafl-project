// ─── Grammar Converter Engine ───────────────────────────────────────────────

// ─── Parsing & Validation ───────────────────────────────────────────────────

function parseRule(line) {
  line = line.trim();
  if (!line) return null;

  // Normalize arrow variants
  const arrowRegex = /\s*(→|->|=>)\s*/;
  const parts = line.split(arrowRegex);
  if (parts.length < 3) return { error: `Invalid rule format: missing arrow (→)`, raw: line };

  const lhs = parts[0].trim();
  const rhs = parts[2].trim();

  if (!/^[A-Z]'?$/.test(lhs)) {
    return { error: `LHS "${lhs}" must be a single uppercase letter (optionally with ')`, raw: line };
  }

  const alternatives = rhs.split(/\s*\|\s*/);
  const productions = [];

  for (const alt of alternatives) {
    productions.push({ lhs, rhs: alt.trim(), raw: `${lhs} → ${alt.trim()}` });
  }
  return productions;
}

function classifyRegularRule(rhs) {
  // ε / epsilon
  if (rhs === 'ε' || rhs === 'epsilon' || rhs === 'eps' || rhs === '') {
    return { type: 'epsilon' };
  }
  // single terminal: a
  if (/^[a-z0-9]$/.test(rhs)) {
    return { type: 'terminal-only', terminal: rhs };
  }
  // right-linear: aB
  if (/^[a-z0-9][A-Z]'?$/.test(rhs)) {
    return { type: 'right-linear', terminal: rhs[0], nonTerminal: rhs.slice(1) };
  }
  // left-linear: Ba
  if (/^[A-Z]'?[a-z0-9]$/.test(rhs)) {
    const nt = rhs.slice(0, -1);
    const t = rhs.slice(-1);
    return { type: 'left-linear', terminal: t, nonTerminal: nt };
  }
  return { type: 'invalid' };
}

function detectLinearity(rules) {
  let hasRight = false, hasLeft = false;
  for (const r of rules) {
    const c = classifyRegularRule(r.rhs);
    if (c.type === 'right-linear') hasRight = true;
    if (c.type === 'left-linear') hasLeft = true;
  }
  if (hasRight && hasLeft) return 'mixed';
  if (hasRight) return 'right-linear';
  if (hasLeft) return 'left-linear';
  return 'right-linear'; // default if only terminals/epsilon
}

function validateRegularGrammar(rules) {
  const errors = [];
  const linearity = detectLinearity(rules);

  if (linearity === 'mixed') {
    errors.push({ rule: null, message: 'Grammar mixes left-linear and right-linear rules. A regular grammar must be purely one or the other.' });
  }

  for (const r of rules) {
    const c = classifyRegularRule(r.rhs);
    if (c.type === 'invalid') {
      errors.push({ rule: r, message: `Rule "${r.raw}" is not a valid regular grammar production. Expected forms: A → aB, A → a, or A → ε` });
    }
  }

  return { valid: errors.length === 0, errors, linearity };
}

// ─── RG → CFG Conversion ───────────────────────────────────────────────────

function convertRGtoCFG(inputText) {
  const lines = inputText.split('\n').filter(l => l.trim());
  const allRules = [];
  const parseErrors = [];

  for (const line of lines) {
    const result = parseRule(line);
    if (!result) continue;
    if (result.error) {
      parseErrors.push(result);
      continue;
    }
    allRules.push(...result);
  }

  if (parseErrors.length > 0) {
    return { success: false, parseErrors };
  }

  const validation = validateRegularGrammar(allRules);
  if (!validation.valid) {
    return { success: false, validationErrors: validation.errors, linearity: validation.linearity };
  }

  // Build the CFG
  const cfgRules = [];
  const explanations = [];
  const comparison = [];

  // Collect all non-terminals and find start symbol
  const nonTerminals = new Set();
  const rhsNonTerminals = new Set();
  allRules.forEach(r => {
    nonTerminals.add(r.lhs);
    const c = classifyRegularRule(r.rhs);
    if (c.nonTerminal) rhsNonTerminals.add(c.nonTerminal);
  });

  const startSymbol = allRules[0]?.lhs || 'S';

  // Check if we need S'
  let needNewStart = false;
  for (const r of allRules) {
    const c = classifyRegularRule(r.rhs);
    if (c.nonTerminal === startSymbol) {
      needNewStart = true;
      break;
    }
  }

  if (needNewStart) {
    const newStart = startSymbol + "'";
    cfgRules.push({ lhs: newStart, rhs: startSymbol, added: true });
    explanations.push(`Added new start symbol ${newStart} → ${startSymbol} because the original start symbol ${startSymbol} appears on the right-hand side of some rules.`);
    comparison.push({ original: '—', cfg: `${newStart} → ${startSymbol}`, badge: 'added' });
  }

  // Copy all existing rules
  for (const r of allRules) {
    cfgRules.push({ lhs: r.lhs, rhs: r.rhs, added: false });
    comparison.push({ original: r.raw, cfg: r.raw, badge: 'no change' });
  }

  // Find terminal states that implicitly accept (non-terminals that appear on
  // RHS but have no production with → ε, and have terminal-only productions
  // making them potential final states)
  const hasEpsilon = new Set();
  const producesTerminalOnly = new Set();
  for (const r of allRules) {
    const c = classifyRegularRule(r.rhs);
    if (c.type === 'epsilon') hasEpsilon.add(r.lhs);
    if (c.type === 'terminal-only') producesTerminalOnly.add(r.lhs);
  }

  // In a right-linear grammar A → aB, B is a "next state". If B only has
  // terminal productions (B → b) that means the string ends there.
  // Those terminal-only rules are already fine in CFG form.
  // But if a non-terminal is referenced on RHS and doesn't have its own rules,
  // it's an implicit accepting state and needs ε.
  for (const nt of rhsNonTerminals) {
    if (!nonTerminals.has(nt)) {
      cfgRules.push({ lhs: nt, rhs: 'ε', added: true });
      explanations.push(`Added ${nt} → ε because ${nt} appears as a non-terminal on the right side of rules but has no productions defined — treating it as an implicit accepting state.`);
      comparison.push({ original: '—', cfg: `${nt} → ε`, badge: 'added' });
    }
  }

  if (explanations.length === 0) {
    explanations.push('All regular grammar rules are already valid CFG rules. No modifications were needed since every regular grammar is inherently a context-free grammar.');
  }

  return {
    success: true,
    cfgRules,
    explanations,
    comparison,
    linearity: validation.linearity,
    startSymbol,
    inputRules: allRules
  };
}

// ─── CFG → RG Conversion ───────────────────────────────────────────────────

function classifyCFGRule(rhs) {
  if (rhs === 'ε' || rhs === 'epsilon' || rhs === 'eps' || rhs === '') {
    return { type: 'epsilon', regular: true };
  }
  if (/^[a-z0-9]$/.test(rhs)) {
    return { type: 'terminal-only', regular: true };
  }
  if (/^[a-z0-9][A-Z]'?$/.test(rhs)) {
    return { type: 'right-linear', regular: true };
  }
  if (/^[A-Z]'?[a-z0-9]$/.test(rhs)) {
    return { type: 'left-linear', regular: true };
  }
  // Non-regular forms
  if (/^[A-Z]'?[A-Z]'?$/.test(rhs)) {
    return { type: 'unit-or-double-nt', regular: false, reason: `Rule produces two non-terminals (${rhs}), which requires a stack-based parser (pushdown automaton) — not expressible by a finite automaton.` };
  }
  // Detect embedded non-terminal between terminals: e.g. aSb, aAb
  if (/^[a-z0-9]+[A-Z]'?[a-z0-9]+$/.test(rhs)) {
    return { type: 'embedded-nt', regular: false, reason: `Rule "${rhs}" places a non-terminal between terminals, creating a nested structure (like aⁿbⁿ) that requires a stack to track matching pairs — this is the hallmark of context-free but non-regular languages.` };
  }
  if (/[A-Z]'?.*[A-Z]'?/.test(rhs) && /[a-z]/.test(rhs)) {
    return { type: 'mixed-complex', regular: false, reason: `Rule "${rhs}" has non-terminals on both sides of terminals, creating nested structure that requires a stack to track.` };
  }
  // Multiple terminals with a non-terminal (e.g. abA, Aab) — more than one terminal
  if (/[A-Z]/.test(rhs) && rhs.length > 2) {
    return { type: 'complex', regular: false, reason: `Rule "${rhs}" has multiple symbols that don't fit any regular grammar form (A → a, A → aB, A → Ba, or A → ε). Regular rules allow at most one terminal and one non-terminal.` };
  }
  return { type: 'complex', regular: false, reason: `Rule "${rhs}" doesn't match any regular grammar form (A → a, A → aB, A → Ba, or A → ε).` };
}

function convertCFGtoRG(inputText) {
  const lines = inputText.split('\n').filter(l => l.trim());
  const allRules = [];
  const parseErrors = [];

  for (const line of lines) {
    const result = parseRule(line);
    if (!result) continue;
    if (result.error) {
      parseErrors.push(result);
      continue;
    }
    allRules.push(...result);
  }

  if (parseErrors.length > 0) {
    return { success: false, parseErrors };
  }

  // Check each rule for regularity
  const violations = [];
  let hasRight = false, hasLeft = false;

  for (const r of allRules) {
    const c = classifyCFGRule(r.rhs);
    if (!c.regular) {
      violations.push({ rule: r, classification: c });
    }
    if (c.type === 'right-linear') hasRight = true;
    if (c.type === 'left-linear') hasLeft = true;
  }

  if (hasRight && hasLeft) {
    violations.push({
      rule: null,
      classification: {
        type: 'mixed-linearity',
        regular: false,
        reason: 'The grammar mixes left-linear and right-linear rules. A regular grammar must use exclusively one form.'
      }
    });
  }

  if (violations.length > 0) {
    return {
      success: false,
      convertible: false,
      violations,
      allRules
    };
  }

  // It IS regular — convert
  const linearity = hasRight ? 'right-linear' : (hasLeft ? 'left-linear' : 'right-linear');
  const comparison = [];
  const explanations = [];
  const rgRules = [];

  for (const r of allRules) {
    rgRules.push({ lhs: r.lhs, rhs: r.rhs });
    comparison.push({ original: r.raw, rg: r.raw, badge: 'no change' });
  }

  explanations.push(`This CFG is already in ${linearity} regular form. All rules conform to the pattern required for a regular grammar, so no transformation is needed.`);

  return {
    success: true,
    convertible: true,
    rgRules,
    explanations,
    comparison,
    linearity
  };
}

// ─── Syntax Highlighting for Textarea ───────────────────────────────────────

function highlightSyntax(text) {
  let html = text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');

  // Non-terminals (uppercase letters, optionally with ')
  html = html.replace(/\b([A-Z]'?)\b/g, '<span class="gc-nt">$1</span>');
  // Terminals (lowercase letters/digits)
  html = html.replace(/\b([a-z0-9])\b/g, '<span class="gc-t">$1</span>');
  // Arrows
  html = html.replace(/(→|->|=>)/g, '<span class="gc-arrow">$1</span>');
  // Epsilon
  html = html.replace(/(ε)/g, '<span class="gc-t">$1</span>');
  // Pipe
  html = html.replace(/(\|)/g, '<span class="gc-arrow">$1</span>');

  return html;
}

// ─── Format Output Rules ────────────────────────────────────────────────────

function formatRuleHTML(lhs, rhs) {
  let formatted = '';
  // LHS
  formatted += `<span class="gc-nt">${lhs}</span>`;
  formatted += `<span class="gc-arrow"> → </span>`;
  // RHS - highlight each character
  for (const ch of rhs) {
    if (/[A-Z]/.test(ch)) {
      formatted += `<span class="gc-nt">${ch}</span>`;
    } else if (ch === "'" ) {
      formatted += `<span class="gc-nt">'</span>`;
    } else if (ch === 'ε') {
      formatted += `<span class="gc-t">ε</span>`;
    } else if (/[a-z0-9]/.test(ch)) {
      formatted += `<span class="gc-t">${ch}</span>`;
    } else {
      formatted += ch;
    }
  }
  return formatted;
}

// ─── UI Controller ──────────────────────────────────────────────────────────

function initConverter() {
  // Textarea syntax overlay sync
  setupTextareaSync('gc-rg-input', 'gc-rg-highlight');
  setupTextareaSync('gc-cfg-input', 'gc-cfg-highlight');

  // Epsilon auto-insert
  setupEpsilonInsert('gc-rg-input');
  setupEpsilonInsert('gc-cfg-input');

  // Convert buttons
  document.getElementById('gc-rg-convert').addEventListener('click', handleRGConvert);
  document.getElementById('gc-cfg-convert').addEventListener('click', handleCFGConvert);

  // Reset buttons
  document.getElementById('gc-rg-reset').addEventListener('click', () => resetTab('rg'));
  document.getElementById('gc-cfg-reset').addEventListener('click', () => resetTab('cfg'));

  // Load Example buttons
  document.getElementById('gc-rg-example').addEventListener('click', loadRGExample);
  document.getElementById('gc-cfg-example').addEventListener('click', loadCFGExample);

  // Copy buttons are bound dynamically when output renders
}

function setupTextareaSync(textareaId, highlightId) {
  const textarea = document.getElementById(textareaId);
  const highlight = document.getElementById(highlightId);

  function sync() {
    highlight.innerHTML = highlightSyntax(textarea.value) + '\n';
    highlight.scrollTop = textarea.scrollTop;
    highlight.scrollLeft = textarea.scrollLeft;
  }

  textarea.addEventListener('input', sync);
  textarea.addEventListener('scroll', () => {
    highlight.scrollTop = textarea.scrollTop;
    highlight.scrollLeft = textarea.scrollLeft;
  });

  sync();
}

function setupEpsilonInsert(textareaId) {
  const textarea = document.getElementById(textareaId);
  textarea.addEventListener('input', () => {
    const pos = textarea.selectionStart;
    const val = textarea.value;
    // Check for "eps" or "epsilon" ending at cursor
    if (val.substring(pos - 7, pos) === 'epsilon') {
      textarea.value = val.substring(0, pos - 7) + 'ε' + val.substring(pos);
      textarea.selectionStart = textarea.selectionEnd = pos - 6;
      textarea.dispatchEvent(new Event('input'));
    } else if (val.substring(pos - 3, pos) === 'eps') {
      // only if not part of 'epsilon'
      if (pos < 4 || val[pos - 4] === '\n' || val[pos - 4] === ' ' || val[pos - 4] === '→') {
        textarea.value = val.substring(0, pos - 3) + 'ε' + val.substring(pos);
        textarea.selectionStart = textarea.selectionEnd = pos - 2;
        textarea.dispatchEvent(new Event('input'));
      }
    }
  });
}

function handleRGConvert() {
  const input = document.getElementById('gc-rg-input').value;
  if (!input.trim()) return;

  const result = convertRGtoCFG(input);
  const outputArea = document.getElementById('gc-rg-output');

  if (!result.success) {
    renderErrors(outputArea, result);
    outputArea.classList.add('visible');
    return;
  }

  renderRGOutput(outputArea, result);
  outputArea.classList.add('visible');
}

function handleCFGConvert() {
  const input = document.getElementById('gc-cfg-input').value;
  if (!input.trim()) return;

  const result = convertCFGtoRG(input);
  const outputArea = document.getElementById('gc-cfg-output');

  if (!result.success) {
    if (result.convertible === false) {
      renderCFGRejection(outputArea, result);
    } else {
      renderErrors(outputArea, result);
    }
    outputArea.classList.add('visible');
    return;
  }

  renderCFGOutput(outputArea, result);
  outputArea.classList.add('visible');
}

function renderErrors(container, result) {
  const errors = result.parseErrors || result.validationErrors || [];
  let html = '<div class="gc-error-panel">';
  html += '<h4>⚠ Validation Errors</h4>';
  for (const e of errors) {
    const msg = e.message || e.error;
    html += `<div class="gc-error-line"><span class="gc-error-icon">✗</span> ${msg}</div>`;
  }
  html += '</div>';
  container.innerHTML = html;
}

function renderRGOutput(container, result) {
  let html = '';

  // Linearity badge
  html += `<div class="gc-linearity-badge">Detected: <strong>${result.linearity}</strong> regular grammar</div>`;

  // Output rules box
  html += '<div class="gc-result-box" id="gc-rg-output-rules">';
  html += '<div class="gc-result-header"><h4>Equivalent CFG</h4><button class="gc-copy-btn" id="gc-rg-copy">Copy Output</button></div>';
  for (const r of result.cfgRules) {
    const cls = r.added ? 'gc-rule-added' : '';
    html += `<div class="gc-rule-line ${cls}">${formatRuleHTML(r.lhs, r.rhs)}${r.added ? ' <span class="gc-badge-added">added</span>' : ''}</div>`;
  }
  html += '</div>';

  // Explanation panel
  html += '<div class="gc-explanation-panel">';
  html += '<h4>Explanation</h4>';
  for (const exp of result.explanations) {
    html += `<p>${exp}</p>`;
  }
  html += '</div>';

  // Comparison table
  html += '<div class="gc-comparison">';
  html += '<h4>Side-by-Side Comparison</h4>';
  html += '<table class="gc-table"><thead><tr><th>Original Regular Grammar</th><th>CFG Rule</th><th>Status</th></tr></thead><tbody>';
  for (const row of result.comparison) {
    const badgeCls = row.badge === 'added' ? 'gc-badge-added' : (row.badge === 'modified' ? 'gc-badge-modified' : 'gc-badge-nochange');
    html += `<tr><td><code>${row.original}</code></td><td><code>${row.cfg}</code></td><td><span class="${badgeCls}">${row.badge}</span></td></tr>`;
  }
  html += '</tbody></table>';
  html += '</div>';

  // Callout box
  html += '<div class="gc-callout">';
  html += '<h4>💡 Why every Regular Grammar is a CFG — but not vice versa</h4>';
  html += `<p>A regular grammar restricts production rules to forms like <code>A → aB</code>, <code>A → a</code>, or <code>A → ε</code>. A context-free grammar allows <em>any</em> combination of terminals and non-terminals on the right side (e.g., <code>A → aBb</code> or <code>A → BC</code>).</p>`;
  html += `<p>Since every regular rule already fits the CFG definition (where RHS can be any string of terminals and non-terminals), your input grammar — for example <code>${result.inputRules[0]?.raw || 'S → aB'}</code> — is automatically a valid CFG without any structural changes.</p>`;
  html += `<p>However, a CFG like <code>A → aAb</code> generates the language {aⁿbⁿ | n ≥ 0}, which cannot be recognized by any finite automaton. The Pumping Lemma for regular languages proves this: any sufficiently long string would need a "pumpable" section, but pumping breaks the balanced structure. This is why CFGs (powered by pushdown automata with a stack) are strictly more powerful than regular grammars (powered by finite automata).</p>`;
  html += '</div>';

  container.innerHTML = html;

  // Re-bind copy button
  document.getElementById('gc-rg-copy').addEventListener('click', () => copyOutput('gc-rg-output-rules'));
}

function renderCFGOutput(container, result) {
  let html = '';

  html += `<div class="gc-linearity-badge">This CFG is <strong>${result.linearity}</strong> — convertible to a regular grammar</div>`;

  html += '<div class="gc-result-box" id="gc-cfg-output-rules">';
  html += '<div class="gc-result-header"><h4>Equivalent Regular Grammar</h4><button class="gc-copy-btn" id="gc-cfg-copy">Copy Output</button></div>';
  for (const r of result.rgRules) {
    html += `<div class="gc-rule-line">${formatRuleHTML(r.lhs, r.rhs)}</div>`;
  }
  html += '</div>';

  html += '<div class="gc-explanation-panel">';
  html += '<h4>Explanation</h4>';
  for (const exp of result.explanations) {
    html += `<p>${exp}</p>`;
  }
  html += '</div>';

  html += '<div class="gc-comparison">';
  html += '<h4>Side-by-Side Comparison</h4>';
  html += '<table class="gc-table"><thead><tr><th>Original CFG</th><th>Regular Grammar Rule</th><th>Status</th></tr></thead><tbody>';
  for (const row of result.comparison) {
    const badgeCls = row.badge === 'added' ? 'gc-badge-added' : 'gc-badge-nochange';
    html += `<tr><td><code>${row.original}</code></td><td><code>${row.rg}</code></td><td><span class="${badgeCls}">${row.badge}</span></td></tr>`;
  }
  html += '</tbody></table>';
  html += '</div>';

  container.innerHTML = html;
  document.getElementById('gc-cfg-copy').addEventListener('click', () => copyOutput('gc-cfg-output-rules'));
}

function renderCFGRejection(container, result) {
  let html = '<div class="gc-rejection-panel">';
  html += '<h4>✗ This CFG cannot be converted to a regular grammar</h4>';
  html += '<div class="gc-rejection-details">';

  for (const v of result.violations) {
    if (v.rule) {
      html += `<div class="gc-violation-line"><span class="gc-error-icon">⚠</span> Rule <code>${v.rule.raw}</code>: ${v.classification.reason}</div>`;
    } else {
      html += `<div class="gc-violation-line"><span class="gc-error-icon">⚠</span> ${v.classification.reason}</div>`;
    }
  }

  html += '</div>';
  html += '<div class="gc-pumping-note">';
  html += '<h5>Why this matters (Pumping Lemma)</h5>';
  html += '<p>Regular languages can be recognized by finite automata — machines with a fixed number of states and no memory stack. If a grammar requires tracking nested or balanced structures (like matching parentheses or equal counts of symbols), it needs a <strong>pushdown automaton</strong> with a stack, which is exactly what CFGs provide.</p>';
  html += '<p>The Pumping Lemma states that for any regular language, sufficiently long strings must contain a repeatable ("pumpable") section. Grammars with rules like <code>A → aAb</code> generate languages where pumping would break the required balance, proving they cannot be regular.</p>';
  html += '</div></div>';

  container.innerHTML = html;
}

function resetTab(prefix) {
  const input = document.getElementById(`gc-${prefix}-input`);
  const output = document.getElementById(`gc-${prefix}-output`);
  input.value = '';
  output.innerHTML = '';
  output.classList.remove('visible');
  // Re-sync highlight
  const highlight = document.getElementById(`gc-${prefix}-highlight`);
  highlight.innerHTML = '\n';
}

function loadRGExample() {
  const example = "S → aA\nA → bB\nA → b\nB → aA\nB → a";
  const textarea = document.getElementById('gc-rg-input');
  textarea.value = example;
  textarea.dispatchEvent(new Event('input'));
}

function loadCFGExample() {
  const textarea = document.getElementById('gc-cfg-input');
  // Provide a valid right-linear CFG that converts successfully
  const example = "S → aA\nA → bB\nA → b\nB → cS\nB → c";
  textarea.value = example;
  textarea.dispatchEvent(new Event('input'));
}

function copyOutput(containerId) {
  const el = document.getElementById(containerId);
  if (!el) return;
  const text = el.innerText;
  navigator.clipboard.writeText(text).then(() => {
    const btn = el.querySelector('.gc-copy-btn');
    if (btn) {
      const orig = btn.textContent;
      btn.textContent = 'Copied!';
      setTimeout(() => { btn.textContent = orig; }, 1500);
    }
  });
}

export { initConverter };
