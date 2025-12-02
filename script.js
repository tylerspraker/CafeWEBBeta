/* Minimal, framework-free UI logic (multi-allergen support) */
const DATA_URL = "./data/menu_allergens.json";

const $ = (q, ctx=document) => ctx.querySelector(q);
const $$ = (q, ctx=document) => [...ctx.querySelectorAll(q)];

/** Why: grouping keeps large menus readable */
function groupByCategory(items){
  const map = new Map();
  for(const it of items){
    const k = it.category || "Uncategorized";
    if(!map.has(k)) map.set(k, []);
    map.get(k).push(it);
  }
  for(const [k, arr] of map){
    arr.sort((a,b)=> a.item.localeCompare(b.item));
  }
  return [...map.entries()].sort((a,b)=> a[0].localeCompare(b[0]));
}

function h(tag, props={}, ...children){
  const el = document.createElement(tag);
  for(const [k,v] of Object.entries(props)){
    if(k === "class") el.className = v;
    else if(k === "aria-pressed") el.setAttribute("aria-pressed", String(v));
    else if(k.startsWith("aria-") || k === "role" || k === "id" || k === "title") el.setAttribute(k, v);
    else if(k === "onClick") el.addEventListener("click", v);
    else el[k] = v;
  }
  for(const ch of children.flat()){
    if(ch == null) continue;
    el.appendChild(typeof ch === "string" ? document.createTextNode(ch) : ch);
  }
  return el;
}

function accordion(title, items, badgeClass){
  if(!items.length) return null;
  let open = true;
  const btn = h("button", {class:"acc-btn", role:"button", "aria-expanded":open, onClick: ()=>{
    open = !open;
    btn.setAttribute("aria-expanded", String(open));
    content.style.display = open ? "" : "none";
    caret.textContent = open ? "▾" : "▸";
  }}, title, h("span", {id:""}, "▾"));
  const caret = btn.lastChild;
  const content = h("div", {class:"acc-content"});
  for(const i of items){
    content.appendChild(h("div", {class:`badge ${badgeClass}`}, i.item));
  }
  return h("div", {class:"accordion"},
    h("div", {class:"acc-item"},
      btn,
      content
    )
  );
}

function renderLists(container, title, items, badgeClass){
  const card = h("section", {class:"card"});
  card.appendChild(h("h2", {}, title, h("span", {class:"count"}, ` ${items.length} items`)));
  const section = h("div", {class:"section"});
  const groups = groupByCategory(items);
  for(const [cat, list] of groups){
    const acc = accordion(cat, list, badgeClass);
    if(acc) section.appendChild(acc);
  }
  if(!items.length){
    section.appendChild(h("p", {class:"section muted"}, "No items."));
  }
  card.appendChild(section);
  container.appendChild(card);
}

function listLabel(selected){
  if(selected.size === 0) return "";
  const arr = [...selected];
  if(arr.length === 1) return arr[0];
  return arr.slice(0, -1).join(", ") + " + " + arr[arr.length - 1];
}

async function main(){
  $("#year").textContent = new Date().getFullYear();
  const res = await fetch(DATA_URL);
  const data = await res.json();
  // PRINT_DATE_FILTER: strip any rows like 'Print Date ...' if present
  if (Array.isArray(data.items)) {
    data.items = data.items.filter(x => !/^\s*print\s+date\b/i.test(x.item || ""));
  }

  const state = {
    allergens: data.allergens || [],
    items: data.items || [],
    selected: new Set(),   // multiple allergens
    query: ""
  };

  // Build allergen buttons
  const btnWrap = $("#allergenButtons");
  function rebuildButtons(){
    btnWrap.innerHTML = "";
    for(const a of state.allergens){
      const pressed = state.selected.has(a);
      const btn = h("button", {
        class:"pill focus-ring",
        role:"button",
        "aria-pressed": pressed,
        title: pressed ? "Remove filter" : "Add filter",
        onClick: ()=>{
          if(state.selected.has(a)) state.selected.delete(a);
          else state.selected.add(a);
          rebuildButtons();
          render();
        }
      }, a);
      if(pressed) btn.setAttribute("aria-pressed", "true");
      btnWrap.appendChild(btn);
    }
  }

  // Search
  $("#search").addEventListener("input", (e)=>{
    state.query = e.target.value.toLowerCase();
    render();
  });

  function filteredItems(){
    if(!state.query) return state.items;
    return state.items.filter(x => x.item.toLowerCase().includes(state.query) || (x.category||"").toLowerCase().includes(state.query));
  }

  // For multiple selection:
  // - "Contains" = item contains ANY of the selected allergens (OR)
  // - "Free of"  = item contains NONE of the selected allergens (AND across all -> all false)
  function splitItems(items){
    if(state.selected.size === 0) return {contains:[], free:[]};
    const sel = [...state.selected];
    const contains = items.filter(x => sel.some(a => x.allergens?.[a] === true));
    const free = items.filter(x => sel.every(a => x.allergens?.[a] === false));
    return {contains, free};
  }

  function render(){
    const mount = $("#app");
    mount.innerHTML = "";
    const items = filteredItems();
    if(state.selected.size === 0){
      mount.appendChild(h("div", {class:"card"},
        h("h2", {}, "Pick allergen(s)"),
        h("div", {class:"section"},
          h("p", {class:"muted"}, "Tap one or more allergen buttons to see items that contain ANY of them vs items that are free of ALL of them—grouped by category."),
          h("div", {class:"legend"},
            h("span", {class:"dot yes"}), " Contains any",
            h("span", {class:"spacer"}),
            h("span", {class:"dot no"}), " Free of all",
          )
        )
      ));
      return;
    }
    const split = splitItems(items);
    const selLabel = listLabel(state.selected);
    const grid = h("div", {class:"columns"});
    renderLists(grid, `Contains (any): ${selLabel}`, split.contains, "yes");
    renderLists(grid, `Free of (all): ${selLabel}`, split.free, "no");
    mount.appendChild(grid);
  }

  rebuildButtons();
  render();
}

main().catch(err => {
  const mount = document.getElementById("app");
  mount.innerHTML = `<div class="card"><h2>Error</h2><div class="section"><p>Failed to load data. ${String(err)}</p></div></div>`;
});
