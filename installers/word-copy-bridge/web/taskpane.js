/* Word selection -> semantic HTML clipboard bridge. No content is uploaded. */
(() => {
  const button = document.getElementById("copy");
  const status = document.getElementById("status");
  const setStatus = (message) => { status.textContent = message; };
  const local = (node) => node.localName.split(":").pop().toLowerCase();
  const descendants = (node, name) => Array.from(node.getElementsByTagName("*")).filter((item) => local(item) === name);
  const children = (node) => Array.from(node.children);
  const escapeHtml = (value) => value.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
  const escapeLatex = (value) => value.replace(/[{}]/g, (char) => `\\${char}`);

  function math(node) {
    const name = local(node);
    const kids = children(node);
    const child = (tag) => kids.find((item) => local(item) === tag);
    const visit = (item) => item ? math(item) : "";
    const all = () => kids.map(visit).join("");
    const text = node.textContent || "";
    switch (name) {
      case "omath": case "omathpara": case "e": case "num": case "den": case "fname": case "r": return all();
      case "t": return text;
      case "f": return `\\frac{${child("num") ? visit(child("num")) : ""}}{${child("den") ? visit(child("den")) : ""}}`;
      case "ssup": return `{${visit(child("e"))}}^{${visit(child("sup"))}}`;
      case "ssub": return `{${visit(child("e"))}}_{${visit(child("sub"))}}`;
      case "ssubsup": return `{${visit(child("e"))}}_{${visit(child("sub"))}}^{${visit(child("sup"))}}`;
      case "rad": return `\\sqrt{${visit(child("e"))}}`;
      case "func": return `${visit(child("fname"))}\\left(${visit(child("e"))}\\right)`;
      case "d": {
        const props = descendants(node, "begchr"); const ends = descendants(node, "endchr");
        const begin = props[0]?.getAttribute("m:val") || props[0]?.getAttribute("val") || "(";
        const end = ends[0]?.getAttribute("m:val") || ends[0]?.getAttribute("val") || ")";
        return `\\left${begin}${visit(child("e"))}\\right${end}`;
      }
      case "nary": {
        const chrNode = descendants(node, "chr")[0];
        const chr = chrNode?.getAttribute("m:val") || chrNode?.getAttribute("val") || "∑";
        const symbol = ({ "∑": "\\sum", "∏": "\\prod", "∫": "\\int", "⋃": "\\bigcup", "⋂": "\\bigcap" })[chr] || chr;
        return `${symbol}_{${visit(child("sub"))}}^{${visit(child("sup"))}}${visit(child("e"))}`;
      }
      case "mr": return kids.filter((item) => local(item) === "e").map(visit).join(" & ");
      case "m": return `\\begin{matrix}${kids.filter((item) => local(item) === "mr").map(visit).join(" \\\\ ")}\\end{matrix}`;
      case "chr": case "ctrlpr": case "rpr": case "fpr": case "dpr": case "narypr": case "scriptr": case "radpr": case "mpr": return "";
      default: return all() || escapeLatex(text.trim());
    }
  }

  function relationMap(parts) {
    const result = new Map();
    const relPart = parts.find((part) => /\/word\/_rels\/document\.xml\.rels$/.test(part.name));
    if (!relPart) return result;
    const xml = new DOMParser().parseFromString(relPart.xml, "application/xml");
    for (const rel of Array.from(xml.getElementsByTagName("Relationship"))) {
      const target = rel.getAttribute("Target");
      if (rel.getAttribute("Type")?.endsWith("/image") && target) {
        const path = target.startsWith("/") ? target : `/word/${target.replace(/^\.\.\//, "")}`;
        result.set(rel.getAttribute("Id"), path.replace(/\/{2,}/g, "/"));
      }
    }
    return result;
  }

  function serializePackage(ooxml) {
    const pkg = new DOMParser().parseFromString(ooxml, "application/xml");
    if (pkg.querySelector("parsererror")) throw new Error("تعذّرت قراءة محتوى Word المحدد.");
    const parts = Array.from(pkg.getElementsByTagNameNS("*", "part")).map((part) => {
      const name = part.getAttribute("pkg:name") || part.getAttribute("name") || "";
      const data = Array.from(part.children).find((item) => local(item) === "xmldata" || local(item) === "binarydata");
      return { name, contentType: part.getAttribute("pkg:contentType") || part.getAttribute("contentType") || "image/png", xml: data?.textContent || "", node: data?.firstElementChild || null, binary: local(data || { localName: "" }) === "binarydata" };
    });
    const documentPart = parts.find((part) => /\/word\/document\.xml$/.test(part.name));
    if (!documentPart?.node) throw new Error("لم يعثر Word على نص السؤال المحدد.");
    const rels = relationMap(parts);
    const numberingPart = parts.find((part) => /\/word\/numbering\.xml$/.test(part.name));
    const listKinds = new Map();
    if (numberingPart?.node) {
      const abstractKinds = new Map();
      for (const abstract of descendants(numberingPart.node, "abstractnum")) {
        const id = abstract.getAttribute("w:abstractNumId") || abstract.getAttribute("abstractNumId");
        const format = descendants(abstract, "numFmt")[0]?.getAttribute("w:val") || descendants(abstract, "numFmt")[0]?.getAttribute("val");
        if (id) abstractKinds.set(id, format || "bullet");
      }
      for (const number of descendants(numberingPart.node, "num")) {
        const id = number.getAttribute("w:numId") || number.getAttribute("numId");
        const abstractId = descendants(number, "abstractNumId")[0]?.getAttribute("w:val") || descendants(number, "abstractNumId")[0]?.getAttribute("val");
        if (id && abstractId) listKinds.set(id, abstractKinds.get(abstractId) || "bullet");
      }
    }
    const binaryParts = new Map(parts.filter((part) => part.binary).map((part) => [part.name, part]));
    const images = descendants(documentPart.node, "drawing").concat(descendants(documentPart.node, "pict"));
    const imageByNode = new Map();
    for (const drawing of images) {
      const blip = descendants(drawing, "blip")[0] || descendants(drawing, "imagedata")[0];
      const rid = blip?.getAttribute("r:embed") || blip?.getAttribute("r:id");
      const path = rels.get(rid);
      const image = path && binaryParts.get(path);
      if (image) imageByNode.set(drawing, `<img src="data:${escapeHtml(image.contentType)};base64,${image.xml}" alt="صورة من Word" />`);
    }

    const inline = (node) => {
      const name = local(node);
      if (name === "t") return escapeHtml(node.textContent || "");
      if (name === "omath" || name === "omathpara") {
        const latex = math(node).trim();
        // Keeping math inline avoids invalid block elements inside Word paragraphs.
        return `<span data-type="inline-math" data-latex="${escapeHtml(latex)}"></span>`;
      }
      if (imageByNode.has(node)) return imageByNode.get(node);
      if (["drawing", "pict"].includes(name)) return "";
      if (name === "tab") return "&emsp;";
      if (name === "br" || name === "cr") return "<br>";
      if (name === "r") {
        const props = children(node).find((item) => local(item) === "rpr");
        const content = children(node).filter((item) => local(item) !== "rpr").map(inline).join("");
        if (!props) return content;
        const tags = [];
        if (descendants(props, "b").length) tags.push("strong");
        if (descendants(props, "i").length) tags.push("em");
        if (descendants(props, "u").length) tags.push("u");
        return tags.reduceRight((value, tag) => `<${tag}>${value}</${tag}>`, content);
      }
      if (["ppr", "rpr", "tblpr", "trpr", "tcpr", "sectpr", "bookmarkstart", "bookmarkend", "prooferr", "permstart", "permend", "commentrange start", "commentrangestart", "commentrangeend"].includes(name)) return "";
      return children(node).map(inline).join("");
    };
    const blocks = (node) => children(node).map((child) => {
      const name = local(child);
      if (name === "p") {
        const properties = children(child).find((item) => local(item) === "ppr");
        const numberId = descendants(properties || child, "numid")[0]?.getAttribute("w:val") || descendants(properties || child, "numid")[0]?.getAttribute("val");
        const kind = numberId ? listKinds.get(numberId) : null;
        // Word includes empty paragraphs for spacing and at the ends of table cells.
        // They are not meaningful question content and become noisy blank lines on paste.
        const content = inline(child).replace(/(?:<br\s*\/?>\s*){2,}/gi, "<br>");
        const visibleText = content
          .replace(/<[^>]*>/g, "")
          .replace(/&(?:nbsp|#160);/gi, " ")
          .replace(/[\u00a0\u200b\ufeff\s]/g, "");
        if (!visibleText && !/data-type="inline-math"|<img\b/i.test(content)) return "";
        if (kind) return /^(?:bullet|none)$/i.test(kind) ? `<ul><li>${content}</li></ul>` : `<ol><li>${content}</li></ol>`;
        return `<p dir="auto">${content}</p>`;
      }
      if (name === "tbl") {
        const rows = children(child).filter((row) => local(row) === "tr").map((row) => `<tr>${children(row).filter((cell) => local(cell) === "tc").map((cell) => `<td>${blocks(cell) || "<p><br></p>"}</td>`).join("")}</tr>`).join("");
        return `<table><tbody>${rows}</tbody></table>`;
      }
      return "";
    }).join("");
    const body = descendants(documentPart.node, "body")[0] || documentPart.node;
    let html = blocks(body);
    // Word returns a selected cell as a one-cell table. Treat that as a text
    // selection; keep genuine multi-cell tables intact when users select them.
    const parsedHtml = new DOMParser().parseFromString(html, "text/html");
    const tables = Array.from(parsedHtml.body.children).filter((element) => element.tagName === "TABLE");
    if (tables.length === 1 && parsedHtml.body.children.length === 1) {
      const cells = tables[0].querySelectorAll(":scope > tbody > tr > td, :scope > tbody > tr > th, :scope > tr > td, :scope > tr > th");
      const rows = tables[0].querySelectorAll(":scope > tbody > tr, :scope > tr");
      if (rows.length === 1 && cells.length === 1) html = cells[0].innerHTML;
    }
    if (!html.replace(/<[^>]*>/g, "").trim() && !html.includes("data-latex") && !html.includes("<img")) throw new Error("حدّد نصًا أو معادلة أو جدولًا في Word أولًا.");
    return html;
  }

  function plainFromHtml(html) {
    const doc = new DOMParser().parseFromString(html, "text/html");
    doc.querySelectorAll("[data-type$='math']").forEach((el) => { el.textContent = `\\(${el.getAttribute("data-latex") || ""}\\)`; });
    return (doc.body.innerText || doc.body.textContent || "")
      .replace(/\r\n?/g, "\n")
      .replace(/[\t ]+\n/g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
  }

  button.addEventListener("click", () => {
    button.disabled = true;
    setStatus("جارٍ تحويل التحديد…");
    Office.context.document.getSelectedDataAsync(Office.CoercionType.Ooxml, async (result) => {
      try {
        if (result.status !== Office.AsyncResultStatus.Succeeded) throw new Error("تعذّر قراءة التحديد. حدّد نصًا في مستند Word وحاول مجددًا.");
        const html = serializePackage(result.value);
        const plain = plainFromHtml(html);
        if (!navigator.clipboard?.write || typeof ClipboardItem === "undefined") throw new Error("هذا الإصدار من Word لا يتيح النسخ المنسق. افتح الإضافة في Word على الويب أو حدّث Word.");
        await navigator.clipboard.write([new ClipboardItem({ "text/html": new Blob([html], { type: "text/html" }), "text/plain": new Blob([plain], { type: "text/plain" }) })]);
        const formulaCount = (html.match(/data-type="(?:inline|block)-math"/g) || []).length;
        setStatus(`تم النسخ بنجاح${formulaCount ? `، مع ${formulaCount} معادلة قابلة للتحرير` : ""}. الصق المحتوى في حقل السؤال.`);
      } catch (error) {
        setStatus(error instanceof Error ? error.message : "حدث خطأ أثناء نسخ التحديد.");
      } finally { button.disabled = false; }
    });
  });

  Office.onReady((info) => {
    if (info.host !== Office.HostType.Word) { setStatus("افتح هذه الإضافة من داخل Microsoft Word."); return; }
    button.disabled = false;
    setStatus("جاهز. حدّد السؤال أو المعادلة في Word ثم انسخها إلى المنصة.");
  });
})();
