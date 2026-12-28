import { expect, test } from "bun:test";
import { endOf, find, parse, remove, set, valueOf } from "../../src/guest/jsonc.ts";

const loose = { comments: true, trailingCommas: true };

test("plain JSON reads as JSON.parse reads it", () => {
  for (const text of ['{}', '[]', '{"a":1}', ' { "a" : [ 1 , -2.5e3 , true , false , null , "x" ] , "b" : { "c" : {} } } ', '"only"', '0', '-0.5', '1E+2', '[[[]]]', '{"a\\n\\u00e9\\"\\\\\\/":"\\b\\f\\r\\t"}', '{"a":"// not a comment /* nor this */ {[,"}', "{\r\n  \"a\": 1\r\n}\r\n"]) {
    expect(JSON.stringify(valueOf(parse(text)))).toBe(JSON.stringify(JSON.parse(text)));
  }
});

test("what isn't JSON is refused", () => {
  for (const text of ['', ' ', '{', '}', '{"a"}', '{"a":}', '{"a":1,}', '[1,]', '[1 2]', '{"a":1 "b":2}', '{a:1}', "{'a':1}", '{"a":1}}', '{"a":1} x', '[01]', '[1.]', '[.5]', '[+1]', '[1e]', '[tru]', '[truex]', '[nulll]', '"a', '"a\nb"', '"a\tb"', '"\\x"', '"\\u12G4"', '[,]', '{,}', '[1,,2]', '{"a":1} // c', '/* c */ {}', '[NaN]', '[undefined]']) {
    expect(() => parse(text)).toThrow();
  }
  expect(() => parse("[".repeat(5000) + "]".repeat(5000))).toThrow("too deep");
});

test("comments and last commas only where they are allowed", () => {
  const text = '\ufeff// first\n{ /* a */ "a" /* b */ : /* c */ 1 /* d */ , // e\n "b": [ 1, /* f */ 2, ], /* g */ }\n// last';
  expect(valueOf(parse(text, loose))).toEqual({ a: 1, b: [1, 2] });
  expect(() => parse(text, { comments: true })).toThrow("comma");
  expect(() => parse('{"a":1,}', { trailingCommas: true })).not.toThrow();
  expect(() => parse('{"a":1}//x', { trailingCommas: true })).toThrow("comment");
  expect(() => parse('{} /* open', loose)).toThrow("without an end");
  expect(() => parse('{,}', loose)).toThrow();
  expect(() => parse('[1,,]', loose)).toThrow();
});

test("each node knows its place", () => {
  const text = '{ "a": [10, {"b": "x"}], "a": 2 }';
  const root = parse(text);
  const at = (path: (string | number)[]) => { const n = find(root, path)!; return text.slice(n.offset, endOf(n)); };
  expect(at([])).toBe(text);
  expect(at(["a"])).toBe('[10, {"b": "x"}]');
  expect(at(["a", 0])).toBe("10");
  expect(at(["a", 1, "b"])).toBe('"x"');
  const property = find(root, ["a"])!.parent!;
  expect(text.slice(property.offset, endOf(property))).toBe('"a": [10, {"b": "x"}]');
  expect(property.parent).toBe(root);
  for (const path of [["c"], ["a", 2], ["a", -1], ["a", "b"], ["a", 0, "x"], [0]]) expect(find(root, path)).toBeUndefined();
  // The first of two with one name is found, and the last one counts as the value, as for JSON.parse.
  expect(valueOf(root).a).toBe(2);
  expect(Object.getPrototypeOf(valueOf(parse('{"__proto__":{"x":1}}')))).toBeNull();
});

test("set changes one value and leaves every other character", () => {
  const text = '{ // keep\n  "a": 1, /* and this */\n  "b": [ 1, 2 ],\n}';
  expect(set(text, ["a"], { x: 1 }, loose)).toBe(text.replace('"a": 1', '"a": {"x":1}'));
  expect(set(text, ["b", 1], "two", loose)).toBe(text.replace("1, 2", '1, "two"'));
  expect(set(text, ["c"], 3, loose)).toBe(text.replace("{", '{"c": 3,'));
  expect(set(text, ["b", 5], 3, loose)).toBe(text.replace("1, 2", "1, 2,3"));
  expect(set(text, ["c", "d", 0, "e"], true, loose)).toBe(text.replace("{", '{"c": {"d":[{"e":true}]},'));
  expect(set("{}", ["a"], 1)).toBe('{"a": 1}');
  expect(set('{"a":[]}', ["a", 0], 1)).toBe('{"a":[1]}');
  expect(set('{"a":1}', [], [2])).toBe("[2]");
  // A value in the way of a path is no place to put anything.
  expect(() => set('{"a":1}', ["a", "b"], 2)).toThrow("Can't put");
  expect(set('{"a":{}}', ["a", "b", "c"], 2)).toBe('{"a":{"b": {"c":2}}}');
  expect(() => set("[1]", ["a"], 2)).toThrow("Can't put");
  expect(() => set('{"a":', ["a"], 2)).toThrow();
  for (const [t, path] of [[text, ["a"]], [text, ["c"]], [text, ["b", 5]]] as const) expect(() => parse(set(t, [...path], { n: [1, "x"] }, loose), loose)).not.toThrow();
});

test("remove takes one entry and its comma", () => {
  expect(remove('{"a":1}', ["a"])).toBe("{}");
  expect(remove('{"a":1,"b":2,"c":3}', ["a"])).toBe('{"b":2,"c":3}');
  expect(remove('{"a":1,"b":2,"c":3}', ["b"])).toBe('{"a":1,"c":3}');
  expect(remove('{"a":1,"b":2,"c":3}', ["c"])).toBe('{"a":1,"b":2}');
  expect(remove('{ "a": 1 , "b": 2 }', ["b"])).toBe('{ "a": 1 }');
  expect(remove("[1]", [0])).toBe("[]");
  expect(remove("[1, 2, 3]", [0])).toBe("[2, 3]");
  expect(remove("[1, 2, 3]", [1])).toBe("[1, 3]");
  expect(remove("[1, 2, 3]", [2])).toBe("[1, 2]");
  expect(remove('[{"id":"x"}, {"id":"m"}]', [1])).toBe('[{"id":"x"}]');
  expect(remove('{"a":{"b":[1,{"c":2}]}}', ["a", "b", 1, "c"])).toBe('{"a":{"b":[1,{}]}}');
  expect(remove('{"a":1}', ["b"])).toBe('{"a":1}');
  expect(remove("[1]", [3])).toBe("[1]");
  expect(remove('{ // c\n "a": 1, "b": 2, }', ["b"], loose)).toBe('{ // c\n "a": 1, }');
  // The only one takes its comma with it, and in an array all that was between the brackets.
  expect(remove('{ "a": 1 /* c */ , // d\n}', ["a"], loose)).toBe("{ // d\n}");
  expect(remove("[ 1, // c\n]", [0], loose)).toBe("[]");
  expect(remove("[1, /* c */ 2, 3]", [0], loose)).toBe("[2, 3]");
  expect(remove("[1, 2 /* c */ , 3, ]", [2], loose)).toBe("[1, 2, ]");
  expect(() => remove("{}", [])).toThrow();
});

test("what was put in comes out again, and the text is as it was", () => {
  // Put in first, it is taken out up to the next one: what was between the bracket and that one is the caller's to keep.
  for (const text of ['{}', '{"x":1}', '{"x": [1, 2,], /* d */ "y": {"z": null,}, }', '{"x": {\r\n\t}\r\n}']) {
    const put = set(text, ["new"], { a: [1] }, loose);
    expect(valueOf(parse(put, loose)).new).toEqual({ a: [1] });
    expect(remove(put, ["new"], loose)).toBe(text);
  }
});
