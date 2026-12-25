// ATX headings. Keep Markdown's zero-to-three spaces of leading indentation.
module.exports = Array.from({length:6}, (_,index) => {
    const level = index + 1;
    return {
        trigger: new RegExp("(?:^|(?<=\\n))( {0,3})h" + level + "$"),
        replacement: match => match[1] + "#".repeat(level) + " $0",
        description: "h" + level + " | " + level + " 级标题 / Markdown heading",
        catalogGroup: "写作与排版/Markdown 标题", catalogTerms: "heading 标题 目录 "+"一二三四五六"[index]+"级标题 "+"一两三四五六"[index]+"个井号 "+level+"级标题 " + "#".repeat(level),
        options: "tr", priority: 30, keepTrailingSpace: true
    };
});
