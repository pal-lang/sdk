/**
 * The outline a language topic follows: under 63 lines (at most 100 columns each), brief
 * first, tables over prose, RIGHT and WRONG pairs, glossary terms only.
 * Replace every `<…>`.
 */
export const TOPIC_TEMPLATE = `# lang/<id>: PAL in <Language>

What each PAL declaration and stage kind is in <Language>. Markers use \`<comment>\`.

| PAL | In <Language> |
| --- | --- |
| \`routine\` | <a function, a method, …> |
| \`async routine\` | <…, or "no async: not checked"> |
| \`class\` | <…> |
| \`data\` | <…> |
| \`enum\` | <…> |
| \`protocol\` | <…> |
| constant | <a module-level name> |

| Stage kind | Resolves to |
| --- | --- |
| \`&name\` | the region between \`<comment> pal-anchor: name\` markers in the mapped function |
| \`name\` | <a function or name of the covered file; a sibling method in a class> |
| \`::name\` | <an imported name, or a symbol of another file of the source> |
| \`scope::name\` | <routine scope: …; class scope: …; module scope: …> |
| \`value.member\` | <a member of a parameter, an assigned name or a field> |

Test units: <framework: what one test unit is>.

RIGHT
\`\`\`<id>
<3–8 lines: a marker directly above the unit it governs>
\`\`\`

WRONG
\`\`\`<id>
<3–8 lines: the exact mistake to avoid>
\`\`\`
`;
