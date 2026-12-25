// any型の値から読んでいる項目名のうち、どこにも定義・代入されていないもの(書きまちがい)を探す: node tools/anyprops.mjs
import ts from 'typescript'; import path from 'node:path';
const cfg = ts.parseJsonConfigFileContent(ts.readConfigFile('tsconfig.json', ts.sys.readFile).config, ts.sys, '.'), P = ts.createProgram(cfg.fileNames, cfg.options), C = P.getTypeChecker();
const decl = new Map(), use = new Map(), libs = new Set(), own = (f) => !f.isDeclarationFile && /(^|\/)src\//.test(f.fileName) && !f.fileName.includes('node_modules');
const add = (n) => decl.set(n, (decl.get(n) || 0) + 1), nameOf = (n) => (n && (ts.isIdentifier(n) || ts.isStringLiteral(n) || ts.isPrivateIdentifier(n)) ? n.text : null);
for (const f of P.getSourceFiles()) { const mine = own(f); const V = (n) => {
  if (ts.isPropertyDeclaration(n) || ts.isMethodDeclaration(n) || ts.isPropertySignature(n) || ts.isMethodSignature(n) || ts.isGetAccessor(n) || ts.isSetAccessor(n) || ts.isPropertyAssignment(n) || ts.isShorthandPropertyAssignment(n) || (ts.isParameter(n) && n.modifiers?.length) || ts.isEnumMember(n)) { const k = nameOf(n.name); if (k) mine ? add(k) : libs.add(k); }
  if (mine) { if (ts.isBinaryExpression(n) && n.operatorToken.kind >= ts.SyntaxKind.FirstAssignment && n.operatorToken.kind <= ts.SyntaxKind.LastAssignment && ts.isPropertyAccessExpression(n.left)) add(n.left.name.text);
    if (ts.isPropertyAccessExpression(n)) { const t = C.getTypeAtLocation(n.expression); if (t.flags & ts.TypeFlags.Any) { const as = ts.isBinaryExpression(n.parent) && n.parent.left === n && n.parent.operatorToken.kind === ts.SyntaxKind.EqualsToken; if (!as) { const k = n.name.text; if (!use.has(k)) use.set(k, []); const q = f.getLineAndCharacterOfPosition(n.name.getStart()); use.get(k).push(path.relative('.', f.fileName) + ':' + (q.line + 1) + ' ' + n.getText().slice(-50)); } } }
    if (ts.isBindingElement(n)) { const k = nameOf(n.propertyName || n.name); if (k) add('=' + k); } }
  ts.forEachChild(n, V); }; V(f); }
const bad = [...use].filter(([k]) => !decl.has(k) && !libs.has(k)); console.log('■ 定義も代入もない項目:', bad.length); for (const [k, l] of bad) console.log('  ' + k + '  … ' + l.slice(0, 3).join(' | ').replace(/\n/g, ' '));
// 代入はあるが、読んでいる所も無いもの(むだ、またはつなぎ忘れ)
const text = P.getSourceFiles().filter(own).map((f) => f.text).join('\n'), once = [...decl].filter(([k]) => !k.startsWith('=') && k.length > 2 && (text.match(new RegExp('\\b' + k.replace('$', '\\$') + '\\b', 'g')) || []).length === 1); console.log('■ 1か所にしか出てこない名前:', once.map(([k]) => k).join(' '));
