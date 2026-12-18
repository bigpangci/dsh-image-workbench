window.__ModuleLoader__.load({ id: 'dsh-image-workbench', factory: function (require) {
var module = { exports: {} };
var exports = module.exports;

var __create = Object.create;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __getProtoOf = Object.getPrototypeOf;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name2 in all)
    __defProp(target, name2, { get: all[name2], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toESM = (mod, isNodeMode, target) => (target = mod != null ? __create(__getProtoOf(mod)) : {}, __copyProps(
  // If the importer is in node compatibility mode or this is not an ESM
  // file that has been converted to a CommonJS file using a Babel-
  // compatible transform (i.e. "__esModule" has not been set), then set
  // "default" to the CommonJS "module.exports" for node compatibility.
  isNodeMode || !mod || !mod.__esModule ? __defProp(target, "default", { value: mod, enumerable: true }) : target,
  mod
));
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// src/client/index.js
var index_exports = {};
__export(index_exports, {
  __test: () => __test,
  apply: () => apply,
  inject: () => inject,
  name: () => name
});
module.exports = __toCommonJS(index_exports);

// src/client/shared/constants.js
var API = "/api/image-workbench";
var MAX_REFS = 10;
var IMAGE_WORKBENCH_TAB_ID = "dsh-image-workbench";
var IMAGE_WORKBENCH_TAB_KIND = "image-workbench";
var SLOT_DEFS = {
  base: { label: "\u539F\u56FE", hint: "\u8981\u4FEE\u6539 / \u6362\u88C5 / \u91CD\u7ED8\u7684\u539F\u56FE" },
  character: { label: "\u89D2\u8272", hint: "\u56FA\u5B9A\u4EBA\u7269\u957F\u76F8\u4E0E\u7279\u5F81" },
  outfit: { label: "\u670D\u9970", hint: "\u670D\u88C5\u3001\u914D\u9970\u53C2\u8003" },
  pose: { label: "\u59FF\u52BF", hint: "\u52A8\u4F5C\u4E0E\u6784\u56FE\u53C2\u8003" },
  scene: { label: "\u573A\u666F", hint: "\u73AF\u5883\u3001\u5149\u7EBF\u4E0E\u6C1B\u56F4\u53C2\u8003" },
  prop: { label: "\u9053\u5177", hint: "\u9053\u5177\u6216\u9759\u7269\u53C2\u8003" },
  extra: { label: "\u8865\u5145", hint: "\u5176\u4ED6\u53C2\u8003\u56FE" }
};
var SLOT_ORDER = ["base", "character", "outfit", "pose", "scene", "prop", "extra"];
var FALLBACK_MODES = {
  free: { id: "free", label: "\u81EA\u7531\u521B\u4F5C", icon: "sparkles", goal: "\u4ECE\u96F6\u5F00\u59CB\uFF0C\u81EA\u7531\u7EC4\u5408\u672C\u5730\u5E93\u3001\u4E0A\u4F20\u7D20\u6750", slots: ["character", "outfit", "pose", "scene", "prop", "extra"], required: [], promptLabel: "\u753B\u9762\u63CF\u8FF0", prompt: "\u7A9D\u5728\u5367\u5BA4\u7684\u5E8A\u4E0A\u770B\u624B\u673A\uFF0C\u5348\u540E\u9633\u5149\u4ECE\u7A97\u5E18\u7F1D\u9699\u7167\u8FDB\u6765\uFF0C\u6C1B\u56F4\u6175\u61D2\u653E\u677E", button: "\u76F4\u63A5\u751F\u6210", showStyles: true },
  edit: { id: "edit", label: "\u5C40\u90E8\u4FEE\u6539", icon: "edit", goal: "\u53EA\u6539\u6307\u5B9A\u5C40\u90E8\u5185\u5BB9\uFF08\u80CC\u666F / \u7269\u4EF6 / \u7EC6\u8282\uFF09\uFF0C\u5176\u4F59\u4FDD\u6301\u4E0D\u53D8", slots: ["base", "character", "extra"], required: ["base"], promptLabel: "\u4FEE\u6539\u63CF\u8FF0", prompt: "\u628A\u539F\u56FE\u91CC\u7684\u80CC\u666F\u6362\u6210\u6D77\u8FB9\u65E5\u843D\uFF0C\u4EBA\u7269\u59FF\u52BF\u548C\u670D\u88C5\u4FDD\u6301\u4E0D\u53D8", button: "\u751F\u6210\u7F16\u8F91\u56FE", showStyles: false },
  wardrobe: { id: "wardrobe", label: "\u6362\u88C5", icon: "shirt", goal: "\u4FDD\u6301\u4EBA\u7269\u957F\u76F8\u3001\u59FF\u52BF\u4E0E\u6784\u56FE\uFF0C\u53EA\u66FF\u6362\u670D\u88C5", slots: ["base", "character", "outfit", "scene", "extra"], required: ["base", "outfit"], promptLabel: "\u6362\u88C5\u8981\u6C42", prompt: "\u4FDD\u6301\u4EBA\u7269\u957F\u76F8\u3001\u59FF\u52BF\u3001\u955C\u5934\u548C\u80CC\u666F\u4E0D\u53D8\uFF0C\u628A\u8863\u670D\u6362\u6210\u53C2\u8003\u56FE\u4E2D\u7684\u670D\u9970\uFF0C\u6CE8\u610F\u670D\u88C5\u6750\u8D28\u4E0E\u8936\u76B1\u81EA\u7136", button: "\u6362\u88C5\u751F\u6210", showStyles: false },
  character: { id: "character", label: "\u89D2\u8272\u51FA\u6F14", icon: "user", goal: "\u56FA\u5B9A\u89D2\u8272\u957F\u76F8\u4E0E\u8BBE\u5B9A\uFF0C\u8BA9\u89D2\u8272\u8FDB\u5165\u65B0\u7684\u573A\u666F\u4E0E\u59FF\u52BF", slots: ["character", "outfit", "pose", "scene", "prop", "extra"], required: ["character"], promptLabel: "\u753B\u9762\u63CF\u8FF0", prompt: "\u8BA9\u89D2\u8272\u51FA\u73B0\u5728\u65B0\u7684\u573A\u666F\u4E2D\uFF0C\u4FDD\u6301\u89D2\u8272\u957F\u76F8\u3001\u53D1\u578B\u548C\u6807\u5FD7\u6027\u7279\u5F81\u4E00\u81F4\uFF0C\u52A8\u4F5C\u81EA\u7136\u653E\u677E", button: "\u89D2\u8272\u751F\u6210", showStyles: true },
  pose: { id: "pose", label: "\u59FF\u52BF\u590D\u523B", icon: "pose", goal: "\u590D\u523B\u53C2\u8003\u56FE\u4E2D\u7684\u52A8\u4F5C\u3001\u6784\u56FE\u548C\u955C\u5934\uFF0C\u4EBA\u7269\u4E0E\u670D\u88C5\u6309\u4F60\u7684\u8BBE\u5B9A", slots: ["character", "outfit", "pose", "scene", "prop", "extra"], required: ["pose"], promptLabel: "\u753B\u9762\u63CF\u8FF0", prompt: "\u4FDD\u6301\u4EBA\u7269\u957F\u76F8\u548C\u670D\u88C5\u8BBE\u5B9A\uFF0C\u6309\u59FF\u52BF\u53C2\u8003\u56FE\u4E2D\u7684\u52A8\u4F5C\u4E0E\u955C\u5934\u6784\u56FE\u91CD\u65B0\u7ED8\u5236\uFF0C\u573A\u666F\u6C1B\u56F4\u4FDD\u6301\u4E00\u81F4", button: "\u59FF\u52BF\u751F\u6210", showStyles: true },
  // 旧版设定图模式：仅保留给旧历史 / 旧项目 / 旧模板做显式兼容，不出现在模式栏或新入口。
  sheet: { id: "sheet", label: "\u8BBE\u5B9A\u56FE / \u4E09\u89C6\u56FE\uFF08\u65E7\u7248\uFF09", icon: "layers", goal: "\u65E7\u7248\u517C\u5BB9\uFF1A\u751F\u6210\u6807\u51C6\u4E09\u89C6\u56FE\u6216\u8BBE\u5B9A\u7A3F", slots: ["character", "outfit", "prop", "scene", "extra"], requiredAny: ["character", "outfit", "prop", "scene"], promptLabel: "\u8BBE\u5B9A\u56FE / \u4E09\u89C6\u56FE\u8981\u6C42", prompt: "\u751F\u6210\u6807\u51C6\u4E09\u89C6\u56FE\u8BBE\u5B9A\u56FE\uFF1A\u6B63\u9762\u3001\u4FA7\u9762\u3001\u80CC\u9762\uFF0C\u4E2D\u6027\u5C55\u793A\u59FF\u6001\uFF0C\u7EAF\u8272\u80CC\u666F\uFF0C\u6BD4\u4F8B\u4E00\u81F4\uFF0C\u4E0D\u6DFB\u52A0\u65E0\u5173\u573A\u666F\u5143\u7D20", button: "\u751F\u6210\u8BBE\u5B9A\u56FE", showStyles: true },
  style: { id: "style", label: "\u98CE\u683C\u91CD\u7ED8", icon: "palette", goal: "\u4FDD\u6301\u539F\u56FE\u4E3B\u4F53\u4E0E\u6784\u56FE\uFF0C\u53EA\u628A\u753B\u9762\u8F6C\u6362\u6210\u65B0\u7684\u753B\u98CE", slots: ["base", "character", "extra"], required: ["base"], promptLabel: "\u91CD\u7ED8\u8981\u6C42", prompt: "\u4FDD\u6301\u539F\u56FE\u4E3B\u4F53\u3001\u59FF\u52BF\u3001\u6784\u56FE\u548C\u573A\u666F\u5E03\u5C40\u4E0D\u53D8\uFF0C\u53EA\u8F6C\u6362\u753B\u98CE\u3001\u7B14\u89E6\u4E0E\u8272\u5F69\u8D28\u611F\uFF0C\u4E0D\u8981\u589E\u5220\u4E3B\u8981\u5143\u7D20", button: "\u98CE\u683C\u91CD\u7ED8", showStyles: true }
};
var MODE_ORDER = ["free", "edit", "wardrobe", "character", "pose"];
function isSelectableMode(id) {
  return id === "style" || MODE_ORDER.indexOf(id) >= 0;
}
var ASPECTS = ["1:1", "3:4", "4:3", "2:3", "3:2", "9:16", "16:9"];
var ASPECT_LABELS = { "1:1": "\u65B9\u5F62", "3:4": "\u7AD6\u5E45", "4:3": "\u6A2A\u5E45", "2:3": "\u957F\u7AD6\u5E45", "3:2": "\u957F\u6A2A\u5E45", "9:16": "\u624B\u673A\u7AD6\u5C4F", "16:9": "\u5BBD\u5C4F" };
var RESOLUTIONS = ["1K", "1.5K", "2K"];
var STYLE_GROUP_LABELS = { photo: "\u6444\u5F71", illustration: "\u63D2\u753B", threeD: "3D / \u624B\u529E", stylized: "\u98CE\u683C\u5316", utility: "\u529F\u80FD" };
var STYLE_PRESETS = [
  { value: "", label: "\u4E0D\u6307\u5B9A\uFF08\u8DDF\u968F\u53C2\u8003\u56FE\uFF09", prompt: "", group: "utility" },
  { value: "photo", label: "\u5199\u5B9E\u4EBA\u50CF\u6444\u5F71", prompt: "\u5199\u5B9E\u4EBA\u50CF\u6444\u5F71\uFF0C\u81EA\u7136\u5149\u7EBF\uFF0C\u771F\u5B9E\u76AE\u80A4\u8D28\u611F", group: "photo" },
  { value: "film", label: "\u7535\u5F71\u611F\u5267\u7167", prompt: "\u7535\u5F71\u611F\u5267\u7167\uFF0C\u6D45\u666F\u6DF1\uFF0C\u7535\u5F71\u7EA7\u6253\u5149", group: "photo" },
  { value: "documentary", label: "\u7EAA\u5B9E\u6293\u62CD", prompt: "\u7EAA\u5B9E\u6444\u5F71\u6293\u62CD\u611F\uFF0C\u81EA\u7136\u73AF\u5883\u5149\uFF0C\u771F\u5B9E\u77AC\u95F4\uFF0C\u8F7B\u5FAE\u9897\u7C92", group: "photo" },
  { value: "studio", label: "\u65F6\u5C1A\u68DA\u62CD", prompt: "\u65F6\u5C1A\u6742\u5FD7\u68DA\u62CD\uFF0C\u5E72\u51C0\u80CC\u666F\uFF0C\u4E13\u4E1A\u5E03\u5149\uFF0C\u9AD8\u7EA7\u8D28\u611F", group: "photo" },
  { value: "anime", label: "\u65E5\u7CFB\u4E8C\u6B21\u5143\u63D2\u753B", prompt: "\u65E5\u7CFB\u4E8C\u6B21\u5143\u63D2\u753B\u98CE\u683C\uFF0C\u5E72\u51C0\u7EBF\u6761\uFF0C\u67D4\u548C\u4E0A\u8272", group: "illustration" },
  { value: "webtoon", label: "\u97E9\u7CFB\u7F51\u6F2B", prompt: "\u97E9\u7CFB\u7F51\u6F2B\u98CE\u683C\uFF0C\u6E05\u723D\u7EBF\u7A3F\uFF0C\u901A\u900F\u914D\u8272\uFF0C\u4EBA\u7269\u7CBE\u81F4", group: "illustration" },
  { value: "watercolor", label: "\u6C34\u5F69\u624B\u7ED8", prompt: "\u6C34\u5F69\u624B\u7ED8\u63D2\u753B\uFF0C\u900F\u660E\u53E0\u8272\uFF0C\u7EB8\u5F20\u7EB9\u7406\uFF0C\u7559\u767D\u547C\u5438\u611F", group: "illustration" },
  { value: "oil", label: "\u539A\u6D82\u6CB9\u753B", prompt: "\u539A\u6D82\u6570\u5B57\u6CB9\u753B\uFF0C\u660E\u663E\u7B14\u89E6\uFF0C\u4E30\u5BCC\u5149\u5F71\u5C42\u6B21\uFF0C\u6CB9\u753B\u8D28\u611F", group: "illustration" },
  { value: "guofeng", label: "\u56FD\u98CE\u5DE5\u7B14", prompt: "\u56FD\u98CE\u5DE5\u7B14\u4E0E\u4E1C\u65B9\u5E7B\u60F3\uFF0C\u7EC6\u817B\u7EBF\u63CF\uFF0C\u96C5\u81F4\u914D\u8272\uFF0C\u7559\u767D\u6784\u56FE", group: "illustration" },
  { value: "pixel", label: "\u50CF\u7D20\u827A\u672F", prompt: "\u50CF\u7D20\u827A\u672F\uFF0C\u6E05\u6670\u50CF\u7D20\u683C\uFF0C\u590D\u53E4\u6E38\u620F\u8272\u5F69", group: "illustration" },
  { value: "2.5d", label: "2.5D \u6E38\u620F\u7ACB\u7ED8", prompt: "2.5D \u6E38\u620F\u89D2\u8272\u7ACB\u7ED8\uFF0C\u7CBE\u81F4\u6E32\u67D3", group: "threeD" },
  { value: "3d", label: "3D \u76F2\u76D2 / \u9ECF\u571F", prompt: "3D \u76F2\u76D2\u624B\u529E\u8D28\u611F\uFF0C\u5706\u6DA6\u9ECF\u571F\u6750\u8D28\uFF0C\u67D4\u548C\u68DA\u62CD\u5149\uFF0C\u7EC6\u8282\u7CBE\u81F4", group: "threeD" },
  { value: "cyber", label: "\u8D5B\u535A\u670B\u514B\u9713\u8679", prompt: "\u8D5B\u535A\u670B\u514B\u98CE\u683C\uFF0C\u9713\u8679\u706F\u5149\uFF0C\u591C\u666F", group: "stylized" },
  { value: "dark", label: "\u6697\u9ED1\u5947\u5E7B", prompt: "\u6697\u9ED1\u5947\u5E7B\u6982\u5FF5\u827A\u672F\uFF0C\u620F\u5267\u6027\u5149\u5F71\uFF0C\u539A\u91CD\u6C1B\u56F4\uFF0C\u53F2\u8BD7\u611F", group: "stylized" },
  { value: "y2k", label: "Y2K \u590D\u53E4", prompt: "Y2K \u5343\u79A7\u590D\u53E4\u98CE\u683C\uFF0C\u9AD8\u9971\u548C\u7CD6\u679C\u8272\uFF0C\u91D1\u5C5E\u4E0E\u5149\u6CFD\u8D28\u611F", group: "stylized" },
  { value: "sheet", label: "\u767D\u5E95\u5168\u8EAB\u5C55\u793A", prompt: "\u7EAF\u767D\u80CC\u666F\uFF0C\u5168\u8EAB\u5C55\u793A\uFF0C\u65E0\u6587\u5B57\u65E0\u6C34\u5370", group: "utility" }
];
var CATS = ["outfits", "scenes", "props", "hairs", "poses"];
var CAT_LABELS = { characters: "\u4EBA\u7269\u7D20\u6750", outfits: "\u670D\u9970", scenes: "\u573A\u666F", props: "\u9053\u5177", hairs: "\u53D1\u578B", poses: "\u59FF\u52BF" };
var ASSET_TYPES = [
  { id: "outfitSet", label: "\u670D\u9970\u5957\u88C5", category: "outfits", hint: "\u6846\u9009\u591A\u4E2A\u90E8\u4EF6\uFF0C\u5408\u6210\u4E00\u5957\u670D\u9970\u7D20\u6750" },
  { id: "outfit", label: "\u670D\u9970\u5355\u54C1", category: "outfits", hint: "\u5355\u4EF6\u670D\u88C5\u6216\u914D\u9970" },
  { id: "hair", label: "\u53D1\u578B", category: "hairs", hint: "\u53D1\u578B\u3001\u53D1\u8272\u4E0E\u5934\u9970\u53C2\u8003" },
  { id: "pose", label: "\u59FF\u52BF", category: "poses", hint: "\u52A8\u4F5C\u3001\u6784\u56FE\u4E0E\u955C\u5934\u53C2\u8003" },
  { id: "scene", label: "\u573A\u666F", category: "scenes", hint: "\u73AF\u5883\u3001\u5149\u7EBF\u4E0E\u6C1B\u56F4\u53C2\u8003" },
  { id: "prop", label: "\u9053\u5177", category: "props", hint: "\u9053\u5177\u3001\u9759\u7269\u6216\u914D\u9970" }
];
var LIB_ASSET_TYPES = { outfitSet: "\u5957\u88C5", outfit: "\u5355\u54C1", hair: "\u53D1\u578B", pose: "\u59FF\u52BF", scene: "\u573A\u666F", prop: "\u9053\u5177" };
var LIB_SORT_OPTIONS = [["updated", "\u6700\u8FD1\u66F4\u65B0"], ["name", "\u540D\u79F0"], ["created", "\u6700\u8FD1\u521B\u5EFA"], ["recent", "\u6700\u8FD1\u4F7F\u7528"]];
var LIB_PAGE_SIZE = 48;
var ASSET_SAVE_CATEGORIES = [["outfits", "\u670D\u9970"], ["scenes", "\u573A\u666F"], ["props", "\u9053\u5177"], ["hairs", "\u53D1\u578B"], ["poses", "\u59FF\u52BF"]];
var ROLE_REF_ROLE_OPTIONS = ["\u5C01\u9762", "\u8138\u90E8", "\u5934\u50CF", "\u5168\u8EAB", "\u4E09\u89C6\u56FE", "\u8F6C\u9762\u677F", "\u8868\u60C5", "\u670D\u88C5", "\u59FF\u52BF", "\u53C2\u8003\u56FE"];
var JOB_KIND_LABELS = { generate: "\u56FE\u7247\u751F\u6210", "tool-generate": "\u5BF9\u8BDD\u751F\u56FE", "batch-generate": "\u6279\u91CF\u751F\u6210", "role-generate": "\u89D2\u8272\u53C2\u8003\u56FE", "role-consistency": "\u89D2\u8272\u4E00\u81F4\u6027\u6D4B\u8BD5", "asset-extract": "\u7D20\u6750\u63D0\u53D6", "image-review": "AI \u6279\u91CF\u8BC4\u56FE", task: "\u540E\u53F0\u4EFB\u52A1" };

// src/client/shared/react.js
var React = __toESM(require("react"), 1);
var h = React.createElement;
var { useState, useEffect, useMemo, useRef, useCallback } = React;

// src/client/shared/api.js
function cx() {
  let out = "";
  for (let i = 0; i < arguments.length; i++) {
    if (arguments[i]) out += (out ? " " : "") + arguments[i];
  }
  return out;
}
async function readJson(res) {
  const text = await res.text();
  let data = null;
  try {
    data = text === "" ? null : JSON.parse(text);
  } catch (e) {
    data = null;
  }
  if (!res.ok) {
    const err = new Error(data && data.error || "HTTP " + res.status);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}
function apiGet(path, opts) {
  const init = { cache: "no-store", credentials: "same-origin" };
  if (opts && opts.signal) init.signal = opts.signal;
  return fetch(API + path, init).then(readJson);
}
function isAbortError(e) {
  return !!(e && (e.name === "AbortError" || e.code === 20));
}
var ACTIVE_CREATE_JOB_KEY = "dsh-iwb:active-create-job:v1";
var ACTIVE_ROLE_JOB_KEY = "dsh-iwb:active-role-job:v1";
var ACTIVE_JOB_TTL_MS = 2 * 60 * 60 * 1e3;
function readStoredJob(key) {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const value = JSON.parse(raw);
    if (!value || typeof value.jobId !== "string" || !value.jobId) return null;
    if (value.savedAt && Date.now() - Number(value.savedAt) > ACTIVE_JOB_TTL_MS) {
      localStorage.removeItem(key);
      return null;
    }
    return value;
  } catch (e) {
    return null;
  }
}
function writeStoredJob(key, value) {
  try {
    if (!value) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
  }
}
var taskStore = {
  state: { create: null, role: null },
  listeners: /* @__PURE__ */ new Set(),
  set: function(kind, value) {
    if (taskStore.state[kind] === value) return;
    taskStore.state = Object.assign({}, taskStore.state, { [kind]: value });
    taskStore.listeners.forEach(function(fn) {
      try {
        fn();
      } catch (e) {
      }
    });
  },
  subscribe: function(fn) {
    taskStore.listeners.add(fn);
    return function() {
      taskStore.listeners.delete(fn);
    };
  }
};
function useActiveTasks() {
  const [snapshot, setSnapshot] = useState(taskStore.state);
  useEffect(function() {
    setSnapshot(taskStore.state);
    return taskStore.subscribe(function() {
      setSnapshot(taskStore.state);
    });
  }, []);
  return snapshot;
}
function apiPost(path, body, opts) {
  const init = {
    method: "POST",
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body || {})
  };
  if (opts && opts.signal) init.signal = opts.signal;
  return fetch(API + path, init).then(readJson);
}
function apiPut(path, body) {
  return fetch(API + path, {
    method: "PUT",
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body || {})
  }).then(readJson);
}
function apiPatch(path, body) {
  return fetch(API + path, {
    method: "PATCH",
    credentials: "same-origin",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body || {})
  }).then(readJson);
}
function apiDelete(path) {
  return fetch(API + path, { method: "DELETE", credentials: "same-origin" }).then(readJson);
}
function createBlobUrlCache(options) {
  const maxEntries = options && options.maxEntries || 160;
  const maxBytes = options && options.maxBytes || 128 * 1024 * 1024;
  const entries = /* @__PURE__ */ new Map();
  let totalBytes = 0;
  let tick = 0;
  function removeEntry(key, entry) {
    if (entries.get(key) !== entry) return;
    entries.delete(key);
    if (entry.bytes) totalBytes = Math.max(0, totalBytes - entry.bytes);
    if (entry.url) {
      try {
        URL.revokeObjectURL(entry.url);
      } catch (e) {
      }
    }
    entry.removed = true;
  }
  function evict() {
    let changed = true;
    while (changed) {
      changed = false;
      for (const pair of entries) {
        if (pair[1].evictWhenFree && pair[1].refs <= 0) {
          removeEntry(pair[0], pair[1]);
          changed = true;
        }
      }
    }
    while (entries.size > maxEntries || totalBytes > maxBytes) {
      let victimKey = "";
      let victim = null;
      for (const pair of entries) {
        const entry = pair[1];
        if (entry.refs > 0 || !entry.url) continue;
        if (!victim || entry.lastUsed < victim.lastUsed) {
          victim = entry;
          victimKey = pair[0];
        }
      }
      if (!victim) break;
      removeEntry(victimKey, victim);
    }
  }
  function release(entry) {
    if (entry.refs > 0) entry.refs--;
    entry.lastUsed = ++tick;
    if (entry.refs <= 0) {
      if (entry.evictWhenFree) removeEntry(entry.key, entry);
      else evict();
    }
  }
  function acquire(key, loader) {
    let entry = entries.get(key);
    if (!entry) {
      entry = { key, refs: 0, lastUsed: ++tick, url: "", bytes: 0, evictWhenFree: false, removed: false };
      const current = entry;
      current.promise = Promise.resolve().then(loader).then(function(loaded) {
        const url = typeof loaded === "string" ? loaded : loaded && loaded.url;
        const bytes = loaded && loaded.bytes ? loaded.bytes : 0;
        if (!url) throw new Error("\u56FE\u7247\u52A0\u8F7D\u5931\u8D25");
        if (current.removed || entries.get(key) !== current) {
          try {
            URL.revokeObjectURL(url);
          } catch (e) {
          }
          throw new Error("\u56FE\u7247\u5DF2\u91CA\u653E");
        }
        current.url = url;
        current.bytes = bytes;
        totalBytes += bytes;
        evict();
        return url;
      }).catch(function(err) {
        if (entries.get(key) === current) entries.delete(key);
        throw err;
      });
      entries.set(key, current);
    }
    entry.refs++;
    entry.lastUsed = ++tick;
    return {
      promise: entry.promise,
      release: function() {
        release(entry);
      }
    };
  }
  function clear() {
    for (const entry of Array.from(entries.values())) {
      if (entry.refs <= 0) removeEntry(entry.key, entry);
      else entry.evictWhenFree = true;
    }
  }
  return { acquire, clear };
}
var appBlobCache = createBlobUrlCache({ maxEntries: 160, maxBytes: 128 * 1024 * 1024 });
var galleryBlobCache = createBlobUrlCache({ maxEntries: 180, maxBytes: 80 * 1024 * 1024 });
function fetchBlobUrl(path) {
  return fetch(path, { credentials: "same-origin" }).then(function(res) {
    if (!res.ok) throw new Error("\u56FE\u7247\u52A0\u8F7D\u5931\u8D25 HTTP " + res.status);
    return res.blob();
  }).then(function(blob) {
    return { url: URL.createObjectURL(blob), bytes: blob.size };
  });
}
function useBlobUrl(path) {
  const [url, setUrl] = useState("");
  useEffect(function() {
    let alive = true;
    setUrl("");
    if (!path) return function() {
      alive = false;
    };
    const lease = appBlobCache.acquire(path, function() {
      return fetchBlobUrl(path);
    });
    lease.promise.then(function(u) {
      if (alive) setUrl(u);
    }).catch(function() {
    });
    return function() {
      alive = false;
      lease.release();
    };
  }, [path]);
  return url;
}
function fileToDataUrl(file) {
  return new Promise(function(resolve, reject) {
    const reader = new FileReader();
    reader.onload = function() {
      resolve(String(reader.result || ""));
    };
    reader.onerror = function() {
      reject(new Error("\u8BFB\u53D6\u56FE\u7247\u5931\u8D25"));
    };
    reader.readAsDataURL(file);
  });
}
function loadImageFromFile(file) {
  return new Promise(function(resolve, reject) {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = function() {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = function() {
      URL.revokeObjectURL(url);
      reject(new Error("\u56FE\u7247\u52A0\u8F7D\u5931\u8D25"));
    };
    img.src = url;
  });
}
async function prepareReferenceDataUrl(file) {
  if (!file || file.type === "image/gif") return fileToDataUrl(file);
  let img;
  try {
    img = await loadImageFromFile(file);
  } catch (e) {
    return fileToDataUrl(file);
  }
  const w = img.naturalWidth || img.width || 0;
  const h2 = img.naturalHeight || img.height || 0;
  if (!w || !h2) return fileToDataUrl(file);
  const maxSide = 1920;
  const scale = Math.min(1, maxSide / Math.max(w, h2));
  const needResize = scale < 1;
  if (!needResize && file.size <= 3 * 1024 * 1024) return fileToDataUrl(file);
  const cw = Math.max(1, Math.round(w * scale));
  const ch = Math.max(1, Math.round(h2 * scale));
  const canvas = document.createElement("canvas");
  canvas.width = cw;
  canvas.height = ch;
  const ctx = canvas.getContext("2d");
  if (!ctx) return fileToDataUrl(file);
  ctx.drawImage(img, 0, 0, cw, ch);
  const keepPng = file.type === "image/png";
  let dataUrl = keepPng ? canvas.toDataURL("image/png") : canvas.toDataURL("image/jpeg", 0.86);
  const maxDataUrlChars = Math.floor(3.4 * 1024 * 1024 * 4 / 3);
  if (dataUrl.length > maxDataUrlChars) dataUrl = canvas.toDataURL("image/jpeg", 0.86);
  if (dataUrl.length > maxDataUrlChars) dataUrl = canvas.toDataURL("image/jpeg", 0.72);
  return dataUrl;
}
function isImageFile(file) {
  if (!file) return false;
  if (file.type && /^image\//.test(file.type)) return true;
  return /\.(png|jpe?g|webp|gif)$/i.test(String(file.name || ""));
}
function hasFileDrop(dataTransfer) {
  if (!dataTransfer) return false;
  const types = dataTransfer.types || [];
  for (let i = 0; i < types.length; i++) if (types[i] === "Files") return true;
  return false;
}
function readFsEntry(entry) {
  if (!entry) return Promise.resolve([]);
  if (entry.isFile) {
    return new Promise(function(resolve, reject) {
      entry.file(resolve, reject);
    }).then(function(file) {
      return [file];
    });
  }
  if (entry.isDirectory) {
    let readBatch = function() {
      return new Promise(function(resolve, reject) {
        reader.readEntries(resolve, reject);
      });
    };
    const reader = entry.createReader();
    return readBatch().then(function walk(batch) {
      if (!batch || !batch.length) return [];
      return Promise.all(batch.map(readFsEntry)).then(function(groups) {
        const flat = [];
        groups.forEach(function(list) {
          list.forEach(function(f) {
            flat.push(f);
          });
        });
        return readBatch().then(function(next) {
          return next && next.length ? walk(next).then(function(rest) {
            return flat.concat(rest);
          }) : flat;
        });
      });
    });
  }
  return Promise.resolve([]);
}
function readDroppedFiles(dataTransfer) {
  const items = dataTransfer && dataTransfer.items;
  if (items && items.length && typeof items[0].webkitGetAsEntry === "function") {
    const entries = [];
    for (let i = 0; i < items.length; i++) {
      const en = items[i].webkitGetAsEntry && items[i].webkitGetAsEntry();
      if (en) entries.push(en);
    }
    if (entries.length) {
      return Promise.all(entries.map(readFsEntry)).then(function(groups) {
        const flat = [];
        groups.forEach(function(list) {
          list.forEach(function(f) {
            flat.push(f);
          });
        });
        return flat;
      });
    }
  }
  return Promise.resolve(Array.from(dataTransfer && dataTransfer.files || []));
}

// src/client/shared/config-model.js
var PROVIDER_FIELD_LABELS = {
  baseUrl: "Base URL",
  model: "Model ID",
  apiKeyEnv: "API Key \u73AF\u5883\u53D8\u91CF / \u51ED\u636E\u540D",
  timeoutSec: "\u8D85\u65F6\uFF08\u79D2\uFF09",
  retry: "\u5931\u8D25\u91CD\u8BD5\u6B21\u6570",
  concurrency: "\u5E76\u53D1\u8BF7\u6C42\u6570",
  pricePerImage: "\u5355\u5F20\u4EF7\u683C\uFF08\u7528\u4E8E\u9884\u7B97\u4F30\u7B97\uFF09",
  priceCurrency: "\u4EF7\u683C\u5E01\u79CD"
};
var PROVIDER_FIELD_HINTS = {
  baseUrl: "\u63A5\u53E3\u57FA\u7840\u5730\u5740\uFF1B\u53EF\u586B\u5B98\u65B9\u7AEF\u70B9\u6216\u81EA\u5B9A\u4E49 / \u4EE3\u7406\u7F51\u5173\u5730\u5740",
  model: "\u586B\u5199\u670D\u52A1\u5546\u6A21\u578B ID\uFF0C\u6216\u670D\u52A1\u5546\u8981\u6C42\u7684\u63A5\u5165\u70B9 / \u6A21\u578B\u6807\u8BC6",
  apiKeyEnv: "DSH \u51ED\u636E\u5B58\u50A8\u4E2D\u7684\u5F15\u7528\u540D\u6216\u672C\u5730\u73AF\u5883\u53D8\u91CF\u540D",
  timeoutSec: "\u5355\u6B21\u8BF7\u6C42\u8D85\u65F6\u65F6\u95F4",
  retry: "\u4EC5\u5BF9 429 / 5xx \u7B49\u53EF\u91CD\u8BD5\u9519\u8BEF\u751F\u6548\uFF1B\u7F51\u7EDC\u8D85\u65F6\u53EF\u80FD\u5DF2\u6263\u8D39",
  concurrency: "\u591A\u5F20\u751F\u6210\u65F6\u540C\u65F6\u8BF7\u6C42\u7684\u6570\u91CF",
  pricePerImage: "\u586B\u5199 Provider \u5355\u5F20\u751F\u6210\u4EF7\u683C\uFF1B\u586B 0 \u8868\u793A\u672A\u914D\u7F6E\uFF0C\u4E0D\u53C2\u4E0E\u9884\u7B97\u62E6\u622A\uFF08\u4EC5\u63D0\u793A\u63D0\u793A\u8BCD\u4E0E\u5F20\u6570\uFF09",
  priceCurrency: "\u9884\u7B97\u4E0E\u6D88\u8D39\u7EDF\u8BA1\u4F7F\u7528\u7684\u5E01\u79CD\uFF0C\u9ED8\u8BA4 CNY\uFF1B\u4E0E\u5355\u4EF7\u5E01\u79CD\u4E00\u81F4\u65F6\u624D\u4F1A\u6309\u91D1\u989D\u62E6\u622A"
};
function providerDraftConfig(cfg, providerId, desc) {
  const c = cfg || {};
  const pid = providerId || c.activeProvider || "ark-seedream";
  const p = c.providers && c.providers[pid] || {};
  const providerDefaults = desc && desc.defaults || {};
  const cap = desc && desc.capabilities || {};
  const d = c.defaults || {};
  const configValues = {};
  Object.keys(providerDefaults).forEach(function(k) {
    if (k === "apiKey") return;
    const fallback = providerDefaults[k];
    let value = p[k];
    if (value === void 0 || value === null) value = fallback;
    configValues[k] = value;
  });
  const resolutions = Array.isArray(cap.resolutions) && cap.resolutions.length ? cap.resolutions : RESOLUTIONS;
  const aspects = Array.isArray(cap.aspects) && cap.aspects.length ? cap.aspects : ASPECTS;
  const formats = Array.isArray(cap.outputFormats) && cap.outputFormats.length ? cap.outputFormats : ["png", "jpeg"];
  const rawBackgrounds = Array.isArray(cap.backgrounds) && cap.backgrounds.length ? cap.backgrounds : ["opaque", "auto"];
  const backgrounds = cap.supportsTransparent === false ? rawBackgrounds.filter(function(b) {
    return b !== "transparent";
  }) : rawBackgrounds;
  const usableBackgrounds = backgrounds.length ? backgrounds : ["opaque"];
  const pick = function(value, list, fallback) {
    return list.indexOf(value) >= 0 ? value : list.indexOf(fallback) >= 0 ? fallback : list[0];
  };
  const resolution = pick(d.resolution, resolutions, "1K");
  const aspect = pick(d.aspect, aspects, "3:4");
  const outputFormat = pick(d.outputFormat, formats, "png");
  let background = pick(d.background, usableBackgrounds, "opaque");
  if (background === "transparent" && outputFormat !== "png" && formats.indexOf("png") >= 0) {
  }
  return {
    providerId: pid,
    apiKey: "",
    hasKey: !!p.hasKey,
    keySource: p.keySource || "none",
    keyHint: p.keyHint || "",
    configValues,
    resolution,
    aspect,
    outputFormat: background === "transparent" && formats.indexOf("png") >= 0 ? "png" : outputFormat,
    background,
    watermark: d.watermark !== false,
    promptMaxChars: d.promptMaxChars || 300,
    compactPrompt: d.compactPrompt !== false,
    agentConfirmBeforeGenerate: d.agentConfirmBeforeGenerate === true,
    autoReviewAfterGenerate: d.autoReviewAfterGenerate === true,
    safetyIdentifier: d.safetyIdentifier || "",
    clearKey: false,
    probe: false
  };
}
function providerConfigPatch(d, desc) {
  const out = {};
  const defs = desc && desc.defaults || {};
  const values = d && d.configValues || {};
  Object.keys(values).forEach(function(key) {
    if (key === "apiKey") return;
    const value = values[key];
    if (typeof defs[key] === "number") {
      const n = Number(value);
      out[key] = Number.isFinite(n) ? n : defs[key];
    } else if (typeof defs[key] === "boolean") {
      out[key] = !!value;
    } else if (defs[key] && typeof defs[key] === "object") {
      try {
        out[key] = typeof value === "string" ? JSON.parse(value) : value;
      } catch (e) {
        out[key] = defs[key];
      }
    } else if (typeof value === "string") {
      out[key] = value;
    }
  });
  out.apiKey = d && d.apiKey ? d.apiKey : "";
  return out;
}
function defaultsPatch(d) {
  return {
    resolution: d.resolution,
    aspect: d.aspect,
    outputFormat: d.outputFormat,
    background: d.background,
    watermark: !!d.watermark,
    promptMaxChars: Number(d.promptMaxChars),
    compactPrompt: !!d.compactPrompt,
    agentConfirmBeforeGenerate: !!d.agentConfirmBeforeGenerate,
    autoReviewAfterGenerate: !!d.autoReviewAfterGenerate,
    safetyIdentifier: d.safetyIdentifier || ""
  };
}
function draftPatch(d, desc) {
  return {
    activeProvider: d.providerId,
    providers: { [d.providerId]: providerConfigPatch(d, desc) },
    defaults: defaultsPatch(d),
    clearKey: !!d.clearKey,
    clearKeyProvider: d.providerId
  };
}
function storageToDraft(info, stats) {
  const s = info || {};
  const overrides = s.overrides || {};
  return {
    root: s.root || s.defaultRoot || "",
    defaultRoot: s.defaultRoot || "",
    libraryDir: overrides.libraryDir || "",
    outputsDir: overrides.outputsDir || "",
    migrate: true,
    current: s,
    stats: stats || null
  };
}
function formatBytes(n) {
  const v = Number(n) || 0;
  if (v < 1024) return v + " B";
  if (v < 1024 * 1024) return (v / 1024).toFixed(1) + " KB";
  if (v < 1024 * 1024 * 1024) return (v / 1024 / 1024).toFixed(1) + " MB";
  return (v / 1024 / 1024 / 1024).toFixed(2) + " GB";
}
function storageSourceLabel(info) {
  if (!info) return "";
  if (info.source === "env") return "\u73AF\u5883\u53D8\u91CF " + (info.envName || "DSH_IMAGE_WORKBENCH_DATA_DIR");
  if (info.source === "pointer") return "\u81EA\u5B9A\u4E49\u4F4D\u7F6E";
  if (info.source === "test") return "\u6D4B\u8BD5\u6A21\u5F0F";
  return "\u9ED8\u8BA4\u4F4D\u7F6E";
}

// src/client/shared/format.js
function groupLibraryItems(items) {
  const entries = {};
  CATS.forEach(function(c) {
    entries[c] = [];
  });
  for (let i = 0; i < (items || []).length; i++) {
    const item = items[i];
    if (!item || !item.category) continue;
    if (!entries[item.category]) entries[item.category] = [];
    entries[item.category].push(item);
  }
  return entries;
}
function formatTime(iso) {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const now = /* @__PURE__ */ new Date();
  const sameDay = d.toDateString() === now.toDateString();
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  if (sameDay) return "\u4ECA\u5929 " + hh + ":" + mm;
  return d.getMonth() + 1 + "/" + d.getDate() + " " + hh + ":" + mm;
}
function formatDurationMs(ms) {
  const n = Number(ms);
  if (!Number.isFinite(n) || n <= 0) return "";
  if (n < 1e3) return Math.round(n) + "ms";
  if (n < 6e4) return (n / 1e3).toFixed(1) + "s";
  return Math.floor(n / 6e4) + "m" + Math.round(n % 6e4 / 1e3) + "s";
}
function resultUsageText(record) {
  if (!record) return "";
  const parts = [];
  const duration = formatDurationMs(record.ms);
  if (duration) parts.push("\u8017\u65F6 " + duration);
  const meta = record.meta && typeof record.meta === "object" ? record.meta : {};
  const usage = meta.usage;
  if (usage && typeof usage === "object") {
    if (usage.generated_images !== void 0) parts.push("\u56FE\u7247 " + usage.generated_images);
    else if (usage.images !== void 0) parts.push("\u56FE\u7247 " + usage.images);
    if (usage.total_tokens !== void 0) parts.push("Token " + usage.total_tokens);
    else if (usage.output_tokens !== void 0) parts.push("\u8F93\u51FA " + usage.output_tokens + " Token");
    else if (usage.output_image_tokens !== void 0) parts.push("\u56FE\u7247 Token " + usage.output_image_tokens);
  } else if (typeof usage === "string" && usage.trim() !== "") {
    parts.push(usage.trim().slice(0, 36));
  }
  if (meta.requestId) parts.push("\u8BF7\u6C42 " + String(meta.requestId).slice(0, 12));
  return parts.join(" \xB7 ");
}
function roleUsageOfRecord(record) {
  const refs = Array.isArray(record && record.refs) ? record.refs : [];
  const groups = [];
  const map = {};
  refs.forEach(function(ref) {
    if (!ref) return;
    const roleId = String(ref.roleId || "");
    const roleName = String(ref.roleName || ref.name || "");
    if (!roleId && !roleName) return;
    const key = roleId || roleName;
    if (!map[key]) {
      map[key] = { roleId, roleName, roleVersion: ref.roleVersion || "", main: false, labels: [] };
      groups.push(map[key]);
    }
    const group = map[key];
    if (ref.roleVersion && !group.roleVersion) group.roleVersion = ref.roleVersion;
    if (ref.roleMain === true) group.main = true;
    const label = String(ref.label || ref.refRole || "\u53C2\u8003\u56FE");
    if (label && group.labels.indexOf(label) < 0) group.labels.push(label);
  });
  if (groups.length === 1) groups[0].main = true;
  return groups;
}
function roleUsageText(record) {
  const groups = roleUsageOfRecord(record);
  if (!groups.length) return "";
  return "\u89D2\u8272\uFF1A" + groups.map(function(g) {
    const name2 = g.roleName || g.roleId;
    const ver = g.roleVersion ? " " + g.roleVersion : "";
    const labels = g.labels.length ? "\uFF08" + g.labels.join(" / ") + "\uFF09" : "";
    return (g.main ? "\u4E3B\u89D2 " : "") + name2 + ver + labels;
  }).join("\uFF1B");
}
function baselineRefRoleForPrompt(prompt, mode) {
  const text = String(prompt || "");
  if (mode === "wardrobe") return "\u670D\u88C5";
  if (mode === "pose") return "\u59FF\u52BF";
  if (/三视图|转面板|设定图/.test(text)) return "\u8F6C\u9762\u677F";
  if (/全身|站姿|立绘/.test(text)) return "\u5168\u8EAB";
  if (/头像|胸像|半身|特写/.test(text)) return "\u5934\u50CF";
  if (/服装|换装|服饰/.test(text)) return "\u670D\u88C5";
  return "\u53C2\u8003\u56FE";
}
function baselineDefaultsForPrompt(prompt, mode) {
  const clean = String(prompt || "").replace(/\s+/g, " ").trim();
  const label = clean ? "\u57FA\u51C6 \xB7 " + clean.slice(0, 26) : "\u57FA\u51C6\u53C2\u8003";
  return {
    refRole: baselineRefRoleForPrompt(clean, mode),
    label: label.slice(0, 80)
  };
}
function baselineDefaultsForRecord(record) {
  return baselineDefaultsForPrompt(record && record.prompt, record && record.mode);
}
function resultFileExt(record) {
  const rel = record && Array.isArray(record.files) ? record.files[0] : "";
  const m = /\.([a-z0-9]+)(?:\?|$)/i.exec(String(rel || ""));
  return m ? `.${m[1].toLowerCase()}` : ".png";
}
function aspectBox(aspect) {
  const parts = String(aspect || "1:1").split(":");
  const w = Number(parts[0]) || 1;
  const hgt = Number(parts[1]) || 1;
  const max = 22;
  if (w >= hgt) return { width: max, height: Math.max(7, Math.round(max * hgt / w)) };
  return { width: Math.max(7, Math.round(max * w / hgt)), height: max };
}
function slotLabel(slot) {
  return SLOT_DEFS[slot] && SLOT_DEFS[slot].label || slot;
}
function clipText(s, max) {
  const t = String(s || "").replace(/\s+/g, " ").trim();
  return t.length > max ? t.slice(0, max - 1) + "\u2026" : t;
}
function fileKeyOf(file) {
  return String(file.name || "") + ":" + String(file.size || 0) + ":" + String(file.lastModified || 0);
}

// src/client/shared/ui.js
function styleOptionNodes(styles, groupLabels) {
  const list = styles || STYLE_PRESETS;
  const labels = groupLabels || STYLE_GROUP_LABELS;
  const defaults = list.filter(function(s) {
    return !s.value;
  });
  const grouped = list.filter(function(s) {
    return !!s.value;
  });
  const map = {};
  grouped.forEach(function(s) {
    const group = s.group || "utility";
    if (!map[group]) map[group] = [];
    map[group].push(s);
  });
  const order = Object.keys(STYLE_GROUP_LABELS).concat(Object.keys(map).filter(function(g) {
    return !Object.hasOwn(STYLE_GROUP_LABELS, g);
  }));
  const nodes = defaults.map(function(s) {
    return h("option", { key: "default:" + s.value, value: s.value }, s.label);
  });
  order.forEach(function(g) {
    if (!map[g] || !map[g].length) return;
    nodes.push(h("optgroup", { key: g, label: labels[g] || g }, map[g].map(function(s) {
      return h("option", { key: s.value, value: s.value }, s.label);
    })));
  });
  return nodes;
}
var ICONS = {
  sparkles: '<path d="M12 3l1.7 5 5 1.7-5 1.7L12 16l-1.7-4.6-5-1.7 5-1.7L12 3z"/><path d="M19 15l.7 2 2 .7-2 .7-.7 2-.7-2-2-.7 2-.7.7-2z"/>',
  edit: '<path d="M4 20h4l11-11-4-4L4 16v4z"/><path d="M13.5 6.5l4 4"/>',
  shirt: '<path d="M8 4l4 3 4-3 4 3-2.5 3.5L16 9v11H8V9l-1.5 1.5L4 7l4-3z"/>',
  user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5"/>',
  pose: '<circle cx="12" cy="5" r="2"/><path d="M12 8v6l-4 5M12 14l4 5M8 11l4 1 4-1"/>',
  layers: '<path d="M12 3l9 5-9 5-9-5 9-5z"/><path d="M3 13l9 5 9-5M3 17l9 5 9-5"/>',
  palette: '<path d="M12 3a9 9 0 1 0 0 18c1.4 0 2-1 2-2 0-1.4-1-2-1-3 0-1.2 1-2 2.4-2H18a3 3 0 0 0 3-3c0-4-4.2-8-9-8z"/><circle cx="8" cy="10" r="1"/><circle cx="12" cy="7" r="1"/><circle cx="16" cy="10" r="1"/>',
  gear: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-2.8 2.8-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6v.2h-4V21a1.7 1.7 0 0 0-1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1L4.2 17l.1-.1a1.7 1.7 0 0 0 .3-1.9A1.7 1.7 0 0 0 3 14H2.8v-4H3a1.7 1.7 0 0 0 1.6-1 1.7 1.7 0 0 0-.3-1.9L4.2 7l2.8-2.8.1.1a1.7 1.7 0 0 0 1.9.3A1.7 1.7 0 0 0 10 3V2.8h4V3a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.3l.1-.1L19.8 7l-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.6 1h.2v4H21a1.7 1.7 0 0 0-1.6 1z"/>',
  upload: '<path d="M12 16V4m0 0L7 9m5-5l5 5"/><path d="M4 16v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="9" cy="10" r="2"/><path d="M21 15l-4.5-4.5L8 19"/>',
  x: '<path d="M6 6l12 12M18 6L6 18"/>',
  refresh: '<path d="M20 11a8 8 0 0 0-14.6-4.4L4 8m0-4v4h4M4 13a8 8 0 0 0 14.6 4.4L20 16m0 4v-4h-4"/>',
  check: '<path d="M5 12l4.5 4.5L19 7"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M7 7l1 13h8l1-13M10 11v5M14 11v5"/>',
  folder: '<path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z"/>',
  star: '<path d="M12 3l2.7 5.5 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.8 1-6.1L3.2 9.4l6.1-.9L12 3z"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>',
  download: '<path d="M12 4v12m0 0l-4-4m4 4l4-4"/><path d="M4 20h16"/>',
  tasks: '<path d="M8 6h12M8 12h12M8 18h12"/><circle cx="4" cy="6" r="1"/><circle cx="4" cy="12" r="1"/><circle cx="4" cy="18" r="1"/>',
  expand: '<path d="M8 3H3v5M16 3h5v5M8 21H3v-5M16 21h5v-5"/>',
  send: '<path d="M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z"/>',
  chat: '<path d="M21 15a2 2 0 0 1-2 2H8l-5 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10z"/><path d="M8 9h8M8 13h5"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.4 9.2a2.6 2.6 0 1 1 4.3 1.9c-.8.6-1.7 1.1-1.7 2.2"/><circle cx="12" cy="17.2" r=".9" fill="currentColor" stroke="none"/>'
};
function Icon(props) {
  const name2 = props && props.name ? props.name : "image";
  const size = props && props.size ? props.size : 16;
  const inner = ICONS[name2] || ICONS.image;
  return h("svg", {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.7,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    className: props && props.className ? props.className : void 0,
    "aria-hidden": true,
    style: { flexShrink: 0 }
  }, h("g", { dangerouslySetInnerHTML: { __html: inner } }));
}
function Img(props) {
  const url = useBlobUrl(props.path || "");
  const style = Object.assign({}, props.style || {});
  if (!url) {
    return h("div", {
      className: cx("iwb-img-ph", props.className),
      style,
      title: props.alt || ""
    }, h(Icon, { name: "image", size: 18 }));
  }
  return h("img", {
    src: url,
    alt: props.alt || "",
    className: cx("iwb-img", props.className),
    style,
    onClick: props.onClick,
    draggable: false
  });
}
function Field(props) {
  return h("label", { className: "iwb-field" }, [
    h("span", { key: "l", className: "iwb-field-label" }, props.label),
    props.children,
    props.hint ? h("span", { key: "h", className: "iwb-field-hint" }, props.hint) : null
  ]);
}
function SearchInput(props) {
  const value = props.value == null ? "" : String(props.value);
  return h("div", { className: cx("iwb-search-box", props.className) }, [
    h(Icon, { key: "i", name: "search", size: 14 }),
    h("input", {
      key: "in",
      type: "text",
      className: "iwb-input small iwb-search-input",
      value,
      placeholder: props.placeholder || "\u641C\u7D22",
      "aria-label": props.placeholder || "\u641C\u7D22",
      onChange: props.onChange
    }),
    value ? h("button", {
      key: "x",
      type: "button",
      className: "iwb-search-clear",
      title: "\u6E05\u7A7A\u641C\u7D22",
      "aria-label": "\u6E05\u7A7A\u641C\u7D22",
      onClick: function() {
        if (props.onClear) props.onClear();
      }
    }, h(Icon, { name: "x", size: 12 })) : null
  ]);
}
function useStableCallback(fn) {
  const ref = useRef(fn);
  ref.current = fn;
  return useCallback(function() {
    return ref.current.apply(this, arguments);
  }, []);
}
function useDialogA11y(active, onClose, ref) {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(function() {
    if (!active) return void 0;
    const node = ref && ref.current;
    const previous = document.activeElement;
    function focusables() {
      if (!node) return [];
      return Array.from(node.querySelectorAll('button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])')).filter(function(el) {
        return !el.disabled && el.getAttribute("aria-hidden") !== "true" && el.getClientRects().length > 0;
      });
    }
    const list = focusables();
    if (list.length) list[0].focus();
    else if (node && typeof node.focus === "function") node.focus();
    function onKeyDown(ev) {
      if (ev.isComposing) return;
      if (ev.key === "Escape") {
        ev.preventDefault();
        if (typeof closeRef.current === "function") closeRef.current();
        return;
      }
      if (ev.key !== "Tab") return;
      const items = focusables();
      if (!items.length) {
        ev.preventDefault();
        if (node && typeof node.focus === "function") node.focus();
        return;
      }
      const current = document.activeElement;
      if (!node || !node.contains(current)) {
        ev.preventDefault();
        (ev.shiftKey ? items[items.length - 1] : items[0]).focus();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      if (ev.shiftKey && current === first) {
        ev.preventDefault();
        last.focus();
      } else if (!ev.shiftKey && current === last) {
        ev.preventDefault();
        first.focus();
      }
    }
    document.addEventListener("keydown", onKeyDown);
    return function() {
      document.removeEventListener("keydown", onKeyDown);
      if (previous && typeof previous.focus === "function") {
        try {
          previous.focus();
        } catch (e) {
        }
      }
    };
  }, [active, ref]);
}
function useGenerateConfirm() {
  const [request, setRequest] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const requestRef = useRef(null);
  const busyRef = useRef(false);
  const mountedRef = useRef(true);
  useEffect(function() {
    mountedRef.current = true;
    return function() {
      mountedRef.current = false;
    };
  }, []);
  const open = useCallback(function(next) {
    requestRef.current = next || null;
    setError("");
    setBusy(false);
    busyRef.current = false;
    setRequest(next || null);
  }, []);
  const cancel = useCallback(function() {
    if (busyRef.current || !requestRef.current) return;
    const current = requestRef.current;
    requestRef.current = null;
    setRequest(null);
    setError("");
    if (typeof current.onCancel === "function") {
      try {
        current.onCancel();
      } catch (e) {
      }
    }
  }, []);
  const confirm = useCallback(async function(options) {
    if (busyRef.current || !requestRef.current) return;
    const current = requestRef.current;
    busyRef.current = true;
    setBusy(true);
    setError("");
    try {
      await current.onConfirm(current.confirmToken, options || {});
      if (!mountedRef.current) return;
      requestRef.current = null;
      setRequest(null);
    } catch (e) {
      if (mountedRef.current) setError(String(e && e.message || e));
    } finally {
      busyRef.current = false;
      if (mountedRef.current) setBusy(false);
    }
  }, []);
  return { request, busy, error, open, cancel, confirm };
}
function HelpTip(props) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState(null);
  const [tipId] = useState(function() {
    return "iwb-help-" + Math.random().toString(36).slice(2, 9);
  });
  const btnRef = useRef(null);
  const bubbleRef = useRef(null);
  const closeTimerRef = useRef(null);
  const pinnedRef = useRef(false);
  const clearCloseTimer = useCallback(function() {
    if (closeTimerRef.current) {
      clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  }, []);
  const measure = useCallback(function() {
    const el = btnRef.current;
    if (!el || typeof window === "undefined") return null;
    const r = el.getBoundingClientRect();
    const width = Math.min(320, Math.max(200, window.innerWidth - 24));
    const left = Math.min(Math.max(12, r.left - 12), Math.max(12, window.innerWidth - width - 12));
    const spaceBelow = window.innerHeight - r.bottom;
    const placeAbove = spaceBelow < 200 && r.top > spaceBelow;
    return {
      width,
      left: Math.round(left),
      top: placeAbove ? null : Math.round(r.bottom + 8),
      bottom: placeAbove ? Math.round(window.innerHeight - r.top + 8) : null
    };
  }, []);
  const show = useCallback(function() {
    clearCloseTimer();
    const next = measure();
    if (next) setPos(next);
    setOpen(true);
  }, [clearCloseTimer, measure]);
  const hide = useCallback(function() {
    clearCloseTimer();
    pinnedRef.current = false;
    setOpen(false);
  }, [clearCloseTimer]);
  const scheduleHide = useCallback(function() {
    if (pinnedRef.current) return;
    clearCloseTimer();
    closeTimerRef.current = setTimeout(function() {
      if (!pinnedRef.current) setOpen(false);
    }, 160);
  }, [clearCloseTimer]);
  useEffect(function() {
    return function() {
      clearCloseTimer();
    };
  }, [clearCloseTimer]);
  useEffect(function() {
    if (!open) return void 0;
    const bubble = bubbleRef.current;
    if (bubble && typeof bubble.showPopover === "function") {
      try {
        bubble.showPopover();
      } catch (e) {
      }
    }
    function reposition() {
      const next = measure();
      if (next) setPos(next);
    }
    function onDocDown(ev) {
      const target = ev.target;
      if (btnRef.current && btnRef.current.contains(target)) return;
      if (bubbleRef.current && bubbleRef.current.contains(target)) return;
      pinnedRef.current = false;
      setOpen(false);
    }
    function onKeyDown(ev) {
      if (ev.key !== "Escape") return;
      pinnedRef.current = false;
      setOpen(false);
    }
    document.addEventListener("mousedown", onDocDown);
    document.addEventListener("keydown", onKeyDown);
    window.addEventListener("resize", reposition);
    window.addEventListener("scroll", reposition, true);
    return function() {
      document.removeEventListener("mousedown", onDocDown);
      document.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("resize", reposition);
      window.removeEventListener("scroll", reposition, true);
      const node = bubbleRef.current;
      if (node && typeof node.hidePopover === "function") {
        try {
          if (node.matches(":popover-open")) node.hidePopover();
        } catch (e) {
        }
      }
    };
  }, [open, measure]);
  const lines = Array.isArray(props.body) ? props.body : props.body ? [props.body] : [];
  const label = props.label || (props.title ? "\u67E5\u770B\u300C" + props.title + "\u300D\u8BF4\u660E" : "\u67E5\u770B\u8BF4\u660E");
  return h("span", { className: cx("iwb-help-wrap", props.className) }, [
    h("button", {
      key: "btn",
      ref: btnRef,
      type: "button",
      className: cx("iwb-help-btn", open && "open"),
      "aria-label": label,
      "aria-expanded": open ? "true" : "false",
      "aria-describedby": open ? tipId : void 0,
      onMouseEnter: function() {
        show();
      },
      onMouseLeave: function() {
        scheduleHide();
      },
      onFocus: function() {
        show();
      },
      onBlur: function() {
        scheduleHide();
      },
      onMouseDown: function(ev) {
        ev.stopPropagation();
      },
      onClick: function(ev) {
        ev.preventDefault();
        ev.stopPropagation();
        if (pinnedRef.current) hide();
        else {
          pinnedRef.current = true;
          show();
        }
      }
    }, h(Icon, { name: "help", size: 13 })),
    open ? h("div", {
      key: "bubble",
      id: tipId,
      ref: bubbleRef,
      role: "tooltip",
      popover: "manual",
      className: "iwb-help-bubble",
      style: pos ? Object.assign({
        left: pos.left + "px",
        width: pos.width + "px"
      }, pos.top != null ? { top: pos.top + "px" } : { bottom: pos.bottom + "px" }) : void 0,
      onMouseEnter: function() {
        clearCloseTimer();
      },
      onMouseLeave: function() {
        scheduleHide();
      }
    }, [
      props.title ? h("div", { key: "t", className: "iwb-help-title" }, props.title) : null,
      lines.length ? h("div", { key: "b", className: "iwb-help-body" }, lines.map(function(line, i) {
        return h("p", { key: i }, line);
      })) : null
    ]) : null
  ]);
}

// src/client/workbench/useWorkbenchSettings.js
function dataWarningsOf(state) {
  const out = [];
  if (state && typeof state.projectsWarning === "string" && state.projectsWarning.trim()) out.push(state.projectsWarning.trim());
  if (state && typeof state.templatesWarning === "string" && state.templatesWarning.trim()) out.push(state.templatesWarning.trim());
  if (state && typeof state.preferencesWarning === "string" && state.preferencesWarning.trim()) out.push(state.preferencesWarning.trim());
  return out;
}
function useWorkbenchSettings(options = {}) {
  const active = options.active !== false;
  const toast = typeof options.toast === "function" ? options.toast : null;
  const onSaved = options.onSaved;
  const onStorageSaved = options.onStorageSaved;
  const [config, setConfig] = useState(null);
  const [providers, setProviders] = useState([]);
  const providersRef = useRef([]);
  const [providerDrafts, setProviderDrafts] = useState({});
  const [draft, setDraft] = useState(null);
  const [storageDraft, setStorageDraft] = useState(null);
  const [stats, setStats] = useState(null);
  const [stateData, setStateData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [configWarning, setConfigWarning] = useState("");
  const [modelResult, setModelResult] = useState(null);
  const [storageResult, setStorageResult] = useState(null);
  const [busy, setBusy] = useState("");
  const [cleanupArmed, setCleanupArmed] = useState(false);
  const [historyDays, setHistoryDays] = useState("");
  const [tasksDays, setTasksDays] = useState("");
  const [retentionArmed, setRetentionArmedState] = useState(false);
  const aliveRef = useRef(true);
  useEffect(function() {
    aliveRef.current = true;
    return function() {
      aliveRef.current = false;
    };
  }, []);
  const setRetentionArmed = useCallback(function(value) {
    setRetentionArmedState(value);
  }, []);
  const applyConfigResponse = useCallback(function(r, keepId) {
    const list = Array.isArray(r && r.providers) && r.providers.length ? r.providers : providersRef.current;
    const cfg = r && r.config || {};
    setConfigWarning(r && typeof r.configWarning === "string" ? r.configWarning : "");
    const drafts = {};
    for (const p of list) {
      if (p && p.id) drafts[p.id] = providerDraftConfig(cfg, p.id, p);
    }
    const fallbackId = list[0] && list[0].id || "ark-seedream";
    const activeId = keepId && drafts[keepId] ? keepId : cfg.activeProvider && drafts[cfg.activeProvider] ? cfg.activeProvider : drafts[fallbackId] ? fallbackId : Object.keys(drafts)[0];
    if (activeId && !drafts[activeId]) {
      const desc2 = list.find(function(p) {
        return p && p.id === activeId;
      }) || null;
      drafts[activeId] = providerDraftConfig(cfg, activeId, desc2);
    }
    providersRef.current = list;
    setConfig(cfg);
    setProviders(list);
    setProviderDrafts(drafts);
    setDraft(function(prev) {
      if (!activeId || !drafts[activeId]) return null;
      return Object.assign({}, drafts[activeId], { probe: prev ? !!prev.probe : false });
    });
  }, []);
  const load = useCallback(function() {
    setLoading(true);
    setError("");
    return Promise.all([
      apiGet("/config"),
      apiGet("/storage"),
      apiGet("/state")
    ]).then(function(arr) {
      if (!aliveRef.current) return;
      applyConfigResponse(arr[0], null);
      const st = arr[1] || {};
      setStorageDraft(storageToDraft(st.storage, st.stats));
      setStats(st.stats || null);
      setStateData(arr[2] || null);
    }).catch(function(e) {
      if (!aliveRef.current) return;
      setError(String(e && e.message || e));
    }).finally(function() {
      if (aliveRef.current) setLoading(false);
    });
  }, [applyConfigResponse]);
  useEffect(function() {
    if (!active) return;
    setModelResult(null);
    setStorageResult(null);
    setCleanupArmed(false);
    setRetentionArmed(false);
    load();
  }, [active, load, setRetentionArmed]);
  const currentProvider = (providers || []).find(function(p) {
    return p && p.id === (draft && draft.providerId);
  }) || {
    id: draft && draft.providerId ? draft.providerId : "",
    label: draft && draft.providerId ? draft.providerId : "Provider",
    description: "",
    capabilities: {},
    defaults: {},
    limits: {}
  };
  const providerDefaults = currentProvider && currentProvider.defaults || {};
  const configKeys = Object.keys(providerDefaults).filter(function(k) {
    return k !== "apiKey" && k !== "apiKeyEnv";
  });
  const desc = (providers || []).find(function(p) {
    return p && p.id === (draft && draft.providerId);
  }) || null;
  const defs = desc && desc.defaults || {};
  function update(key, value) {
    setDraft(function(prev) {
      if (!prev) return prev;
      const next = Object.assign({}, prev, { [key]: value });
      setProviderDrafts(function(map) {
        return Object.assign({}, map, { [next.providerId]: next });
      });
      return next;
    });
  }
  function updateDraft(patch) {
    if (!draft) return;
    const next = Object.assign({}, draft, patch);
    setDraft(next);
    setProviderDrafts(function(prev) {
      return Object.assign({}, prev, { [next.providerId]: next });
    });
  }
  function updateConfigValue(key, value) {
    if (!draft) return;
    const values = Object.assign({}, draft.configValues || {}, { [key]: value });
    updateDraft({ configValues: values });
  }
  function switchProvider(providerId) {
    if (!providerId) return;
    if (draft && draft.providerId === providerId) return;
    const map = Object.assign({}, providerDrafts);
    if (draft) map[draft.providerId] = draft;
    let next = map[providerId];
    if (!next && config) {
      const p = (providersRef.current || []).find(function(row) {
        return row && row.id === providerId;
      }) || null;
      next = providerDraftConfig(config, providerId, p);
      map[providerId] = next;
    }
    setProviderDrafts(map);
    setDraft(next || null);
    setModelResult(null);
  }
  async function saveModel() {
    if (!draft || busy) return;
    setBusy("model");
    setModelResult(null);
    try {
      const all = Object.assign({}, providerDrafts);
      all[draft.providerId] = draft;
      const payloadProviders = {};
      for (const [id, item] of Object.entries(all)) {
        const pdesc = (providersRef.current || []).find(function(p) {
          return p && p.id === id;
        }) || null;
        payloadProviders[id] = providerConfigPatch(item, pdesc);
      }
      const r = await apiPost("/config", {
        activeProvider: draft.providerId,
        providers: payloadProviders,
        defaults: defaultsPatch(draft),
        clearKey: !!draft.clearKey,
        clearKeyProvider: draft.providerId
      });
      applyConfigResponse(r, draft.providerId);
      setModelResult({ ok: true, message: "\u6A21\u578B\u914D\u7F6E\u5DF2\u4FDD\u5B58" });
      if (onSaved && r && r.config) onSaved(r.config);
      if (toast) toast("\u6A21\u578B\u914D\u7F6E\u5DF2\u4FDD\u5B58", "success");
    } catch (e) {
      setModelResult({ ok: false, message: String(e && e.message || e) });
    } finally {
      setBusy("");
    }
  }
  async function testModel(probe) {
    if (!draft || busy) return;
    setBusy("test");
    setModelResult(null);
    try {
      const r = await apiPost("/config/test", { patch: draftPatch(draft, desc), probe: !!probe });
      setModelResult(r);
    } catch (e) {
      setModelResult({ ok: false, message: String(e && e.message || e) });
    } finally {
      setBusy("");
    }
  }
  function updateStorage(key, value) {
    setStorageDraft(function(prev) {
      return prev ? Object.assign({}, prev, { [key]: value }) : prev;
    });
  }
  function resetStorageDefaults() {
    setStorageDraft(function(prev) {
      if (!prev) return prev;
      return Object.assign({}, prev, { root: prev.defaultRoot || "", libraryDir: "", outputsDir: "" });
    });
    setStorageResult(null);
  }
  async function saveStorage() {
    if (!storageDraft || busy || !storageDraft.current || !storageDraft.current.controllable) return;
    setBusy("storage");
    setStorageResult(null);
    try {
      const r = await apiPost("/storage", {
        root: storageDraft.root,
        libraryDir: storageDraft.libraryDir,
        outputsDir: storageDraft.outputsDir,
        migrate: !!storageDraft.migrate
      });
      setStorageDraft(storageToDraft(r && r.storage, r && r.stats));
      setStats(r && r.stats || stats);
      setCleanupArmed(false);
      const migrated = r && Array.isArray(r.migrated) ? r.migrated.length : 0;
      const warns = r && Array.isArray(r.warnings) && r.warnings.length ? "\uFF1B\u8B66\u544A\uFF1A" + r.warnings.join("\uFF1B") : "";
      setStorageResult({ ok: true, message: (migrated > 0 ? "\u5B58\u50A8\u4F4D\u7F6E\u5DF2\u66F4\u65B0\uFF0C\u5DF2\u5B89\u5168\u8FC1\u79FB " + migrated + " \u9879\u6570\u636E" : "\u5B58\u50A8\u4F4D\u7F6E\u5DF2\u66F4\u65B0") + warns });
      try {
        const fresh = await apiGet("/config");
        if (fresh && fresh.config) applyConfigResponse(fresh, draft ? draft.providerId : null);
      } catch {
      }
      if (onStorageSaved) onStorageSaved(r);
      if (toast) toast("\u5B58\u50A8\u4F4D\u7F6E\u5DF2\u66F4\u65B0", "success");
    } catch (e) {
      setStorageResult({ ok: false, message: String(e && e.message || e) });
    } finally {
      setBusy("");
    }
  }
  async function runCleanup(mode, extra) {
    if (busy) return;
    const nextBusy = extra && (extra.historyDays || extra.tasksDays) ? "retention" : mode;
    setBusy(nextBusy);
    setStorageResult(null);
    try {
      const r = await apiPost("/maintenance/cleanup", Object.assign({ mode }, extra || {}));
      setStorageDraft(function(prev) {
        return prev ? Object.assign({}, prev, { stats: r && r.stats || prev.stats }) : prev;
      });
      setStats(r && r.stats || stats);
      const removed = r && r.removedEntries || 0;
      const freed = r && r.freedBytes || 0;
      const retention = r && r.retention || {};
      const historyPruned = retention.history && retention.history.pruned ? retention.history.pruned : 0;
      const taskPruned = retention.tasks && retention.tasks.pruned ? retention.tasks.pruned : 0;
      const retentionNote = historyPruned || taskPruned ? "\uFF1B\u65E7\u5386\u53F2 " + historyPruned + " \u6761\uFF0C\u65E7\u4EFB\u52A1 " + taskPruned + " \u6761" : "";
      const message = (mode === "all" ? "\u5DF2\u6E05\u7A7A\u56DE\u6536\u7AD9" : "\u5DF2\u6E05\u7406\u8FC7\u671F\u6587\u4EF6") + "\uFF1A\u79FB\u9664 " + removed + " \u9879\uFF0C\u91CA\u653E " + formatBytes(freed) + retentionNote;
      setStorageResult({ ok: true, message });
      if (toast) toast(mode === "all" ? "\u56DE\u6536\u7AD9\u5DF2\u6E05\u7A7A" : "\u8FC7\u671F\u6587\u4EF6\u5DF2\u6E05\u7406", "success");
      return { ok: true, message, raw: r };
    } catch (e) {
      const message = "\u6E05\u7406\u5931\u8D25\uFF1A" + String(e && e.message || e);
      setStorageResult({ ok: false, message });
      return { ok: false, message };
    } finally {
      setBusy("");
    }
  }
  async function runRetentionCleanup() {
    if (busy) return;
    const hd = Number(historyDays);
    const td = Number(tasksDays);
    const hasHistory = Number.isFinite(hd) && hd > 0;
    const hasTasks = Number.isFinite(td) && td > 0;
    if (!hasHistory && !hasTasks) {
      setStorageResult({ ok: false, message: "\u8BF7\u81F3\u5C11\u586B\u5199\u4E00\u4E2A\u5927\u4E8E 0 \u7684\u4FDD\u7559\u5929\u6570" });
      return;
    }
    if (!retentionArmed) {
      setRetentionArmed(true);
      return;
    }
    setRetentionArmed(false);
    return runCleanup("expired", {
      historyDays: hasHistory ? hd : void 0,
      tasksDays: hasTasks ? td : void 0
    });
  }
  async function importBackupFile(file) {
    if (!file || busy) return;
    if (file.size > 256 * 1024 * 1024) {
      setStorageResult({ ok: false, message: "\u5907\u4EFD\u6587\u4EF6\u4E0D\u80FD\u8D85\u8FC7 256MB" });
      return;
    }
    setBusy("import");
    setStorageResult(null);
    try {
      const res = await fetch(API + "/backup/import", {
        method: "POST",
        credentials: "same-origin",
        headers: { "content-type": "application/zip" },
        body: file
      });
      let data = null;
      try {
        data = await res.json();
      } catch (e) {
        data = null;
      }
      if (!res.ok) throw new Error(data && data.error || "HTTP " + res.status);
      if (data && data.stats) {
        setStats(data.stats);
        setStorageDraft(function(prev) {
          return prev ? Object.assign({}, prev, { stats: data.stats }) : prev;
        });
      }
      if (data && data.config && Array.isArray(data.providers)) applyConfigResponse({ config: data.config, providers: data.providers }, null);
      setStorageResult({
        ok: true,
        message: "\u5907\u4EFD\u5BFC\u5165\u5B8C\u6210\uFF1A\u89D2\u8272 " + (data.rolesImported || 0) + " \u4E2A\uFF0C\u7D20\u6750 " + (data.libraryImported || 0) + " \u4E2A" + (data.outputsImported ? "\uFF1B\u56FE\u7247 " + data.outputsImported + " \u5F20" : "") + (data.historyImported ? "\uFF1B\u5386\u53F2 " + data.historyImported + " \u6761" : "") + (data.tasksImported ? "\uFF1B\u4EFB\u52A1 " + data.tasksImported + " \u6761" : "") + (data.configImported ? "\uFF1B\u914D\u7F6E\u5DF2\u6062\u590D\uFF08\u5DF2\u6709 API Key \u4FDD\u6301\u4E0D\u53D8\uFF09" : "")
      });
      if (toast) toast("\u5907\u4EFD\u5DF2\u5BFC\u5165", "success");
      if (onStorageSaved) onStorageSaved(data);
    } catch (e) {
      setStorageResult({ ok: false, message: "\u5BFC\u5165\u5907\u4EFD\u5931\u8D25\uFF1A" + String(e && e.message || e) });
    } finally {
      setBusy("");
    }
  }
  async function exportBackup(full) {
    if (busy) return;
    setBusy("backup");
    setStorageResult(null);
    try {
      const res = await fetch(API + "/backup/export" + (full ? "?full=1" : ""), { credentials: "same-origin" });
      if (!res.ok) {
        let message = "HTTP " + res.status;
        try {
          const data = await res.json();
          if (data && data.error) message = data.error;
        } catch (e) {
        }
        throw new Error(message);
      }
      const blob = await res.blob();
      const disp = res.headers.get("content-disposition") || "";
      const match = /filename="([^"]+)"/.exec(disp);
      const filename = match ? match[1] : "dsh-image-workbench-backup-" + Date.now() + ".zip";
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(function() {
        try {
          URL.revokeObjectURL(url);
        } catch (e) {
        }
      }, 1e4);
      setStorageResult({ ok: true, message: (full ? "\u5B8C\u6574\u5907\u4EFD" : "\u5907\u4EFD") + "\u5DF2\u5BFC\u51FA\uFF1A" + filename + "\uFF08" + formatBytes(blob.size) + "\uFF09" });
    } catch (e) {
      setStorageResult({ ok: false, message: "\u5BFC\u51FA\u5907\u4EFD\u5931\u8D25\uFF1A" + String(e && e.message || e) });
    } finally {
      setBusy("");
    }
  }
  return {
    config,
    providers,
    providerDrafts,
    draft,
    storageDraft,
    stats,
    stateData,
    loading,
    error,
    configWarning,
    dataWarnings: dataWarningsOf(stateData),
    modelResult,
    storageResult,
    setModelResult,
    setStorageResult,
    busy,
    saving: busy === "model",
    testing: busy === "test",
    storageSaving: busy === "storage",
    backupBusy: busy === "backup",
    importBusy: busy === "import",
    cleanupBusy: busy === "expired" || busy === "all" ? busy : "",
    cleanupArmed,
    setCleanupArmed,
    historyDays,
    setHistoryDays,
    tasksDays,
    setTasksDays,
    retentionArmed,
    setRetentionArmed,
    providerId: draft && draft.providerId || "",
    desc,
    defs,
    configKeys,
    currentProvider,
    providerDefaults,
    update,
    updateDraft,
    updateConfigValue,
    switchProvider,
    saveModel,
    testModel,
    updateStorage,
    resetStorageDefaults,
    saveStorage,
    runCleanup,
    runRetentionCleanup,
    importBackupFile,
    exportBackup,
    load,
    applyConfigResponse
  };
}

// src/client/modals/BudgetModal.js
function moneyText(n) {
  const v = Number(n);
  return Number.isFinite(v) ? v.toFixed(2) : "0.00";
}
function formOf(settings) {
  const s = settings || {};
  return {
    currency: s.currency || "CNY",
    requestLimit: s.requestLimit || 0,
    sessionLimit: s.sessionLimit || 0,
    projectLimit: s.projectLimit || 0,
    enforce: s.enforce === "block" ? "block" : "confirm"
  };
}
function limitSummary(settings) {
  const s = settings || {};
  const parts = [];
  if (Number(s.requestLimit) > 0) parts.push("\u5355\u6B21 \u2264 " + moneyText(s.requestLimit));
  if (Number(s.sessionLimit) > 0) parts.push("\u4F1A\u8BDD \u2264 " + moneyText(s.sessionLimit));
  if (Number(s.projectLimit) > 0) parts.push("\u9879\u76EE \u2264 " + moneyText(s.projectLimit));
  return parts.length ? parts.join(" \xB7 ") + " " + (s.currency || "CNY") : "\u672A\u8BBE\u7F6E\u4E0A\u9650\uFF08\u4EC5\u663E\u793A\u4F30\u7B97\u8D39\u7528\uFF09";
}
function BudgetModal(props) {
  const open = !!props.open;
  const onClose = props.onClose;
  const toast = props.toast;
  const dialogRef = useRef(null);
  const [data, setData] = useState(null);
  const [form, setForm] = useState(formOf(null));
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  useDialogA11y(open, onClose, dialogRef);
  function query() {
    const params = [];
    if (props.sessionId) params.push("sessionId=" + encodeURIComponent(props.sessionId));
    if (props.projectId) params.push("projectId=" + encodeURIComponent(props.projectId));
    return params.length ? "?" + params.join("&") : "";
  }
  function load() {
    setLoading(true);
    setError("");
    return apiGet("/budget" + query()).then(function(r) {
      setData(r);
      setForm(formOf(r && r.settings));
    }).catch(function(e) {
      setError(String(e && e.message || e));
    }).finally(function() {
      setLoading(false);
    });
  }
  useEffect(function() {
    if (!open) return;
    setMessage("");
    load();
  }, [open, props.sessionId, props.projectId]);
  if (!open) return null;
  const summary = data && data.summary || { total: 0, sessionSpent: 0, projectSpent: 0, recent: [], currency: form.currency };
  const recent = Array.isArray(summary.recent) ? summary.recent : [];
  function update(key, value) {
    setForm(function(prev) {
      return Object.assign({}, prev, { [key]: value });
    });
    setMessage("");
  }
  async function save() {
    if (saving) return;
    setSaving(true);
    setError("");
    setMessage("");
    try {
      const r = await apiPut("/budget", Object.assign({}, form, {
        sessionId: props.sessionId || "",
        projectId: props.projectId || ""
      }));
      setData(r);
      setForm(formOf(r && r.settings));
      setMessage("\u9884\u7B97\u8BBE\u7F6E\u5DF2\u4FDD\u5B58");
      if (toast) toast("\u9884\u7B97\u8BBE\u7F6E\u5DF2\u4FDD\u5B58", "success");
      if (typeof props.onSaved === "function") props.onSaved(r);
    } catch (e) {
      setError(String(e && e.message || e));
    } finally {
      setSaving(false);
    }
  }
  return h("div", {
    className: "iwb-modal-overlay",
    onMouseDown: function(e) {
      if (e.target === e.currentTarget && !saving) onClose();
    }
  }, h("div", {
    className: "iwb-modal iwb-budget-modal",
    ref: dialogRef,
    tabIndex: -1,
    role: "dialog",
    "aria-modal": true,
    "aria-labelledby": "iwb-budget-title"
  }, [
    h("div", { key: "head", className: "iwb-modal-head" }, [
      h("div", { key: "t" }, [
        h("div", { key: "a", id: "iwb-budget-title", className: "iwb-modal-title" }, "\u9884\u7B97\u4E0E\u6D88\u8D39"),
        h("div", { key: "b", className: "iwb-modal-sub" }, "\u6309\u6A21\u578B\u5355\u4EF7\u4F30\u7B97\u8D39\u7528\uFF1B\u6309\u4F1A\u8BDD / \u9879\u76EE\u7D2F\u8BA1\u6210\u529F\u751F\u6210\u7684\u6D88\u8D39")
      ]),
      h("button", { key: "x", type: "button", className: "iwb-icon-btn", "aria-label": "\u5173\u95ED\u9884\u7B97\u8BBE\u7F6E", disabled: saving, onClick: onClose, title: "\u5173\u95ED" }, h(Icon, { name: "x", size: 18 }))
    ]),
    h("div", { key: "body", className: "iwb-modal-body iwb-budget-body" }, [
      loading && !data ? h("div", { key: "loading", className: "iwb-modal-loading" }, "\u8BFB\u53D6\u9884\u7B97\u4FE1\u606F\u4E2D\u2026") : null,
      data && data.warning ? h("div", { key: "warn", className: "iwb-result-banner bad" }, data.warning) : null,
      data ? h("div", { key: "stats", className: "iwb-budget-stats" }, [
        h("div", { key: "total", className: "iwb-budget-stat" }, [
          h("div", { key: "l", className: "iwb-budget-stat-label" }, "\u7D2F\u8BA1\u6D88\u8D39"),
          h("div", { key: "v", className: "iwb-budget-stat-value" }, moneyText(summary.total) + " " + (summary.currency || form.currency))
        ]),
        h("div", { key: "session", className: "iwb-budget-stat" }, [
          h("div", { key: "l", className: "iwb-budget-stat-label" }, "\u5F53\u524D\u4F1A\u8BDD"),
          h("div", { key: "v", className: "iwb-budget-stat-value" }, props.sessionId ? moneyText(summary.sessionSpent) + " " + (summary.currency || form.currency) : "\u672A\u7ED1\u5B9A\u4F1A\u8BDD")
        ]),
        h("div", { key: "project", className: "iwb-budget-stat" }, [
          h("div", { key: "l", className: "iwb-budget-stat-label" }, "\u5F53\u524D\u9879\u76EE"),
          h("div", { key: "v", className: "iwb-budget-stat-value" }, props.projectId ? moneyText(summary.projectSpent) + " " + (summary.currency || form.currency) : "\u672A\u5173\u8054\u9879\u76EE")
        ])
      ]) : null,
      h("div", { key: "form", className: "iwb-budget-form" }, [
        h("div", { key: "r1", className: "iwb-budget-grid3" }, [
          h(
            Field,
            { key: "cur", label: "\u5E01\u79CD", hint: "\u4E0E\u6A21\u578B\u5355\u5F20\u4EF7\u683C\u5E01\u79CD\u4E00\u81F4\u65F6\u624D\u6309\u91D1\u989D\u62E6\u622A" },
            h("input", { type: "text", className: "iwb-input", value: form.currency, onChange: function(e) {
              update("currency", e.target.value);
            } })
          ),
          h(
            Field,
            { key: "req", label: "\u5355\u6B21\u4E0A\u9650", hint: "0 = \u4E0D\u9650\u5236" },
            h("input", { type: "number", min: 0, step: "0.01", className: "iwb-input", value: form.requestLimit, onChange: function(e) {
              update("requestLimit", Number(e.target.value));
            } })
          ),
          h(
            Field,
            { key: "enforce", label: "\u8D85\u9884\u7B97\u5904\u7406", hint: "\u8B66\u544A\u786E\u8BA4\uFF1A\u9700\u52FE\u9009\u786E\u8BA4\uFF1B\u76F4\u63A5\u62E6\u622A\uFF1A\u7981\u6B62\u63D0\u4EA4" },
            h("select", { className: "iwb-input", value: form.enforce, onChange: function(e) {
              update("enforce", e.target.value);
            } }, [
              h("option", { key: "confirm", value: "confirm" }, "\u8D85\u51FA\u65F6\u8981\u6C42\u660E\u786E\u786E\u8BA4"),
              h("option", { key: "block", value: "block" }, "\u8D85\u51FA\u65F6\u76F4\u63A5\u62E6\u622A")
            ])
          )
        ]),
        h("div", { key: "r2", className: "iwb-budget-grid2" }, [
          h(
            Field,
            { key: "sess", label: "\u4F1A\u8BDD\u9884\u7B97\u4E0A\u9650", hint: "0 = \u4E0D\u9650\u5236\uFF1B\u6309\u4F1A\u8BDD\u7D2F\u8BA1\u6210\u529F\u751F\u6210\u7684\u4F30\u7B97\u8D39\u7528" },
            h("input", { type: "number", min: 0, step: "0.01", className: "iwb-input", value: form.sessionLimit, onChange: function(e) {
              update("sessionLimit", Number(e.target.value));
            } })
          ),
          h(
            Field,
            { key: "proj", label: "\u9879\u76EE\u9884\u7B97\u4E0A\u9650", hint: "0 = \u4E0D\u9650\u5236\uFF1B\u6309\u9879\u76EE\u7D2F\u8BA1\u6210\u529F\u751F\u6210\u7684\u4F30\u7B97\u8D39\u7528" },
            h("input", { type: "number", min: 0, step: "0.01", className: "iwb-input", value: form.projectLimit, onChange: function(e) {
              update("projectLimit", Number(e.target.value));
            } })
          )
        ]),
        h("div", { key: "hint", className: "iwb-budget-hint" }, "\u6A21\u578B\u5355\u5F20\u4EF7\u683C\u5728\u300C\u6A21\u578B\u8BBE\u7F6E \u2192 \u9AD8\u7EA7\u8FDE\u63A5\u8BBE\u7F6E\u300D\u4E2D\u586B\u5199\uFF08pricePerImage / priceCurrency\uFF09\u3002\u672A\u586B\u5199\u65F6\u53EA\u63D0\u793A\u5F20\u6570\u4E0E\u63D0\u793A\u8BCD\uFF0C\u65E0\u6CD5\u6309\u91D1\u989D\u62E6\u622A\u3002")
      ]),
      recent.length ? h("div", { key: "recent", className: "iwb-budget-recent" }, [
        h("div", { key: "t", className: "iwb-budget-recent-title" }, "\u6700\u8FD1\u6D88\u8D39\u8BB0\u5F55"),
        h("div", { key: "list", className: "iwb-budget-recent-list" }, recent.map(function(entry) {
          return h("div", { key: entry.id || entry.at + entry.amount, className: "iwb-budget-recent-row" }, [
            h("span", { key: "a", className: "iwb-budget-recent-amount" }, moneyText(entry.amount) + " " + (entry.currency || "")),
            h("span", { key: "m", className: "iwb-budget-recent-meta" }, [entry.model, entry.kind, entry.at ? String(entry.at).slice(0, 16).replace("T", " ") : ""].filter(Boolean).join(" \xB7 "))
          ]);
        }))
      ]) : null,
      error ? h("div", { key: "err", className: "iwb-validation" }, error) : null,
      message ? h("div", { key: "msg", className: "iwb-result-banner ok" }, message) : null
    ]),
    h("div", { key: "foot", className: "iwb-modal-foot" }, [
      h("div", { key: "hint", className: "iwb-foot-note" }, limitSummary(form)),
      h("div", { key: "actions", className: "iwb-row" }, [
        h("button", { key: "cancel", type: "button", className: "iwb-btn", disabled: saving, onClick: onClose }, "\u5173\u95ED"),
        h("button", { key: "save", type: "button", className: "iwb-btn primary", disabled: saving || loading, onClick: save }, saving ? "\u4FDD\u5B58\u4E2D\u2026" : "\u4FDD\u5B58\u9884\u7B97\u8BBE\u7F6E")
      ])
    ])
  ]));
}
function BudgetSettingsCard() {
  const [data, setData] = useState(null);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  function load() {
    return apiGet("/budget").then(function(r) {
      setData(r);
      setError("");
    }).catch(function(e) {
      setError(String(e && e.message || e));
    });
  }
  useEffect(function() {
    load();
  }, []);
  const settings = data && data.settings;
  const summary = data && data.summary;
  return h(React.Fragment, { key: "budget-card" }, [
    h("section", { key: "card", className: "iwb-settings-card" }, [
      h("div", { key: "h", className: "iwb-settings-card-head" }, [
        h("div", { key: "t", className: "iwb-settings-card-title" }, [h(Icon, { key: "i", name: "tasks", size: 15 }), "\u9884\u7B97\u4E0E\u6D88\u8D39"]),
        h("span", { key: "s", className: "iwb-settings-card-sub" }, settings ? limitSummary(settings) : "\u8BFB\u53D6\u4E2D\u2026")
      ]),
      h("div", { key: "body", className: "iwb-settings-card-body" }, [
        error ? h("div", { key: "e", className: "iwb-settings-hint" }, "\u8BFB\u53D6\u9884\u7B97\u5931\u8D25\uFF1A" + error) : null,
        data && data.warning ? h("div", { key: "w", className: "iwb-settings-hint" }, data.warning) : null,
        summary ? h("div", { key: "stats", className: "iwb-settings-hint" }, "\u7D2F\u8BA1\u6D88\u8D39 " + moneyText(summary.total) + " " + (summary.currency || "CNY") + " \xB7 \u5171 " + (summary.count || 0) + " \u6761\u8BB0\u5F55") : null,
        h("div", { key: "actions", className: "iwb-settings-actions" }, [
          h("button", { key: "open", type: "button", className: "iwb-btn small", onClick: function() {
            setOpen(true);
          } }, "\u8BBE\u7F6E\u9884\u7B97\u4E0E\u67E5\u770B\u6D88\u8D39")
        ])
      ])
    ]),
    open ? h(BudgetModal, {
      key: "budget-modal",
      open: true,
      onClose: function() {
        setOpen(false);
        load();
      },
      onSaved: function() {
        load();
      }
    }) : null
  ]);
}

// src/client/modals/PreferencesModal.js
var EMPTY = { defaultStyle: "", avoid: "", lighting: "", color: "", negativeFeedback: "" };
function PreferencesModal(props) {
  const open = props.open !== false;
  const toast = props.toast;
  const onClose = props.onClose;
  const [form, setForm] = useState(EMPTY);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const dialogRef = useRef(null);
  useDialogA11y(open, function() {
    if (!busy) onClose();
  }, dialogRef);
  useEffect(function() {
    if (!open) return void 0;
    let alive = true;
    setLoading(true);
    setError("");
    apiGet("/preferences").then(function(r) {
      if (!alive) return;
      const p = r && r.preferences || {};
      setForm({
        defaultStyle: p.defaultStyle || props.suggestedStyle || "",
        avoid: p.avoid || "",
        lighting: p.lighting || "",
        color: p.color || "",
        negativeFeedback: p.negativeFeedback || ""
      });
      if (r && r.warning) setError(r.warning);
    }).catch(function(e) {
      if (alive) setError(String(e && e.message || e));
    }).finally(function() {
      if (alive) setLoading(false);
    });
    return function() {
      alive = false;
    };
  }, [open]);
  if (!open) return null;
  function update(field, value) {
    setForm(function(prev) {
      return Object.assign({}, prev, { [field]: value });
    });
  }
  async function save(clear) {
    if (busy) return;
    const payload = clear ? Object.assign({}, EMPTY) : form;
    setBusy(true);
    setError("");
    try {
      const r = await apiPut("/preferences", payload);
      const p = r && r.preferences || payload;
      setForm({
        defaultStyle: p.defaultStyle || "",
        avoid: p.avoid || "",
        lighting: p.lighting || "",
        color: p.color || "",
        negativeFeedback: p.negativeFeedback || ""
      });
      if (toast) toast(clear ? "\u5DF2\u6E05\u7A7A\u5168\u5C40\u521B\u4F5C\u504F\u597D" : "\u5DF2\u4FDD\u5B58\u5168\u5C40\u521B\u4F5C\u504F\u597D", "success");
      if (onClose) onClose();
    } catch (e) {
      setError(String(e && e.message || e));
      if (toast) toast("\u4FDD\u5B58\u504F\u597D\u5931\u8D25\uFF1A" + String(e && e.message || e), "error");
    } finally {
      setBusy(false);
    }
  }
  const styles = STYLE_PRESETS.filter(function(s) {
    return s.value;
  });
  return h("div", {
    className: "iwb-modal-overlay",
    onMouseDown: function(e) {
      if (e.target === e.currentTarget && !busy) onClose();
    }
  }, h("div", { className: "iwb-modal iwb-preferences-modal", ref: dialogRef, tabIndex: -1, role: "dialog", "aria-modal": true, "aria-labelledby": "iwb-pref-title" }, [
    h("div", { key: "head", className: "iwb-modal-head" }, [
      h("div", { key: "t" }, [
        h("div", { key: "a", id: "iwb-pref-title", className: "iwb-modal-title" }, "\u5168\u5C40\u521B\u4F5C\u504F\u597D"),
        h("div", { key: "b", className: "iwb-modal-sub" }, "\u8DE8\u9879\u76EE / \u8DE8\u4F1A\u8BDD\u751F\u6548\uFF1B\u4F1A\u8FDB\u5165\u63D0\u793A\u8BCD\u4F18\u5316\u3001\u7075\u611F\u95EE\u7B54\u4E0E Agent \u4E0A\u4E0B\u6587")
      ]),
      h("button", { key: "x", type: "button", className: "iwb-icon-btn", "aria-label": "\u5173\u95ED\u5168\u5C40\u504F\u597D", disabled: busy, onClick: onClose, title: "\u5173\u95ED" }, h(Icon, { name: "x", size: 18 }))
    ]),
    h("div", { key: "body", className: "iwb-modal-body iwb-preferences-body" }, [
      loading ? h("div", { key: "loading", className: "iwb-review-state" }, [h("span", { key: "s", className: "iwb-spinner" }), "\u8BFB\u53D6\u504F\u597D\u4E2D\u2026"]) : h("div", { key: "form", className: "iwb-preferences-form" }, [
        error ? h("div", { key: "err", className: "iwb-validation" }, error) : null,
        h(
          Field,
          { key: "style", label: "\u9ED8\u8BA4\u753B\u98CE", hint: "\u65B0\u5EFA\u4F1A\u8BDD / \u672A\u6307\u5B9A\u753B\u98CE\u65F6\u9ED8\u8BA4\u4F7F\u7528\uFF1B\u63D0\u793A\u8BCD\u4F18\u5316\u4E0E\u7075\u611F\u95EE\u7B54\u4F1A\u4F18\u5148\u53C2\u8003" },
          h("select", { className: "iwb-input", value: form.defaultStyle, onChange: function(e) {
            update("defaultStyle", e.target.value);
          } }, [
            h("option", { key: "", value: "" }, "\u8DDF\u968F\u6A21\u5F0F / \u4E0D\u6307\u5B9A")
          ].concat(styles.map(function(s) {
            return h("option", { key: s.value, value: s.value }, s.label + "\uFF08" + s.value + "\uFF09");
          })))
        ),
        h(
          Field,
          { key: "avoid", label: "\u907F\u514D\u5143\u7D20", hint: "\u4F8B\u5982\uFF1A\u6587\u5B57\u3001\u6C34\u5370\u3001\u8FC7\u5EA6\u78E8\u76AE\u3001\u590D\u6742\u624B\u90E8\u52A8\u4F5C" },
          h("textarea", { className: "iwb-textarea", rows: 2, value: form.avoid, onChange: function(e) {
            update("avoid", e.target.value);
          } })
        ),
        h("div", { key: "two", className: "iwb-preferences-two" }, [
          h(
            Field,
            { key: "light", label: "\u5149\u7EBF\u504F\u597D", hint: "\u4F8B\u5982\uFF1A\u67D4\u548C\u81EA\u7136\u5149\u3001\u6696\u8272\u4FA7\u9006\u5149" },
            h("input", { type: "text", className: "iwb-input", value: form.lighting, onChange: function(e) {
              update("lighting", e.target.value);
            } })
          ),
          h(
            Field,
            { key: "color", label: "\u8272\u5F69\u504F\u597D", hint: "\u4F8B\u5982\uFF1A\u4F4E\u9971\u548C\u6696\u8C03\u3001\u80F6\u7247\u9897\u7C92\u611F" },
            h("input", { type: "text", className: "iwb-input", value: form.color, onChange: function(e) {
              update("color", e.target.value);
            } })
          )
        ]),
        h(
          Field,
          { key: "negative", label: "\u8D1F\u9762\u53CD\u9988", hint: "\u4E0D\u559C\u6B22\u6216\u9700\u8981\u907F\u514D\u7684\u8868\u73B0\uFF0C\u4F1A\u4F5C\u4E3A\u957F\u671F\u7EA6\u675F\u53C2\u8003" },
          h("textarea", { className: "iwb-textarea", rows: 2, value: form.negativeFeedback, onChange: function(e) {
            update("negativeFeedback", e.target.value);
          } })
        )
      ])
    ]),
    h("div", { key: "foot", className: "iwb-modal-foot" }, [
      h("div", { key: "note", className: "iwb-foot-note" }, "\u504F\u597D\u4FDD\u5B58\u5728\u672C\u5730 workbench/preferences.json\uFF1B\u53EF\u968F\u65F6\u4FEE\u6539\u6216\u6E05\u7A7A\uFF0C\u4E0D\u4F1A\u5199\u5165\u9879\u76EE Style Bible\u3002"),
      h("div", { key: "acts", className: "iwb-row" }, [
        h("button", { key: "clear", type: "button", className: "iwb-btn small", disabled: busy || loading, onClick: function() {
          save(true);
        } }, "\u6E05\u7A7A\u504F\u597D"),
        h("button", { key: "save", type: "button", className: "iwb-btn primary small", disabled: busy || loading, onClick: function() {
          save(false);
        } }, busy ? "\u4FDD\u5B58\u4E2D\u2026" : "\u4FDD\u5B58\u504F\u597D")
      ])
    ])
  ]));
}

// src/client/modals/ConfigModal.js
function ConfigModal(props) {
  const open = props.open;
  const onClose = props.onClose;
  const toast = props.toast;
  const dialogRef = useRef(null);
  const backupInputRef = useRef(null);
  const [showPreferences, setShowPreferences] = useState(false);
  const [showBudget, setShowBudget] = useState(false);
  const ws = useWorkbenchSettings({
    active: open,
    toast,
    onSaved: props.onSaved,
    onStorageSaved: props.onStorageSaved
  });
  const {
    draft,
    providerDrafts,
    loading,
    error: loadError,
    configWarning,
    dataWarnings,
    modelResult: result,
    setModelResult: setResult,
    storageDraft,
    storageResult,
    setStorageResult,
    saving,
    testing,
    storageSaving,
    backupBusy,
    importBusy,
    busy,
    cleanupBusy,
    cleanupArmed,
    setCleanupArmed,
    historyDays,
    setHistoryDays,
    tasksDays,
    setTasksDays,
    retentionArmed,
    setRetentionArmed,
    update,
    updateConfigValue,
    switchProvider,
    updateStorage,
    resetStorageDefaults,
    saveStorage,
    runCleanup,
    runRetentionCleanup,
    importBackupFile,
    exportBackup
  } = ws;
  const providerList = ws.providers;
  const save = ws.saveModel;
  const validate = ws.testModel;
  useDialogA11y(open, onClose, dialogRef);
  if (!open) return null;
  const currentProvider = ws.currentProvider || (providerList || []).find(function(p) {
    return p.id === (draft && draft.providerId);
  }) || {
    id: draft && draft.providerId ? draft.providerId : "",
    label: draft && draft.providerId ? draft.providerId : "Provider",
    description: "",
    capabilities: {},
    defaults: {},
    limits: {}
  };
  const providerDefaults = currentProvider && currentProvider.defaults || {};
  const providerConfigKeys = Object.keys(providerDefaults).filter(function(k) {
    return k !== "apiKey";
  });
  const basicProviderKeys = providerConfigKeys.filter(function(k) {
    return typeof providerDefaults[k] === "string" && k !== "baseUrl" && k !== "apiKeyEnv";
  });
  const advancedProviderKeys = providerConfigKeys.filter(function(k) {
    return basicProviderKeys.indexOf(k) < 0;
  });
  const cap = currentProvider && currentProvider.capabilities || {};
  const capResolutions = Array.isArray(cap.resolutions) && cap.resolutions.length ? cap.resolutions : RESOLUTIONS;
  const capAspects = Array.isArray(cap.aspects) && cap.aspects.length ? cap.aspects : ASPECTS;
  const capFormats = Array.isArray(cap.outputFormats) && cap.outputFormats.length ? cap.outputFormats : ["png", "jpeg"];
  const capBackgroundsRaw = Array.isArray(cap.backgrounds) && cap.backgrounds.length ? cap.backgrounds : ["opaque", "transparent", "auto"];
  const capBackgrounds = cap.supportsTransparent === false ? capBackgroundsRaw.filter(function(b) {
    return b !== "transparent";
  }) : capBackgroundsRaw;
  const usableBackgrounds = capBackgrounds.length ? capBackgrounds : ["opaque"];
  const apiKeyEnvName = draft && draft.configValues && draft.configValues.apiKeyEnv || providerDefaults.apiKeyEnv || "ARK_API_KEY";
  function renderProviderField(key) {
    if (!draft) return null;
    const defVal = providerDefaults[key];
    const value = draft.configValues && draft.configValues[key] !== void 0 ? draft.configValues[key] : defVal;
    const lim = currentProvider.limits && currentProvider.limits[key] || {};
    const label = PROVIDER_FIELD_LABELS[key] || key;
    const hint = PROVIDER_FIELD_HINTS[key] || "";
    if (typeof defVal === "number") {
      return h(
        Field,
        { key, label, hint },
        h("input", {
          type: "number",
          min: lim.min,
          max: lim.max,
          step: lim.step || 1,
          className: "iwb-input",
          value: value === void 0 || value === null ? "" : value,
          onChange: function(e) {
            updateConfigValue(key, e.target.value);
          }
        })
      );
    }
    if (typeof defVal === "boolean") {
      return h(
        Field,
        { key, label, hint },
        h(
          "select",
          { className: "iwb-input", value: value ? "1" : "0", onChange: function(e) {
            updateConfigValue(key, e.target.value === "1");
          } },
          [["1", "\u5F00\u542F"], ["0", "\u5173\u95ED"]].map(function(x) {
            return h("option", { key: x[0], value: x[0] }, x[1]);
          })
        )
      );
    }
    if (defVal && typeof defVal === "object") {
      const text = typeof value === "string" ? value : JSON.stringify(value, null, 2);
      return h(
        Field,
        { key, label, hint: hint || "JSON \u914D\u7F6E" },
        h("textarea", { className: "iwb-textarea", rows: 2, value: text, onChange: function(e) {
          updateConfigValue(key, e.target.value);
        } })
      );
    }
    return h(
      Field,
      { key, label, hint },
      h("input", {
        type: "text",
        className: "iwb-input",
        value: value === void 0 || value === null ? "" : String(value),
        onChange: function(e) {
          updateConfigValue(key, e.target.value);
        }
      })
    );
  }
  const body = !draft ? h("div", { className: "iwb-modal-loading" }, loadError || "\u8BFB\u53D6\u914D\u7F6E\u4E2D\u2026") : h("div", { className: "iwb-modal-body" }, [
    configWarning ? h("div", { key: "config-warning", className: "iwb-result-banner bad" }, configWarning) : null,
    dataWarnings && dataWarnings.length ? h("div", { key: "data-warnings", className: "iwb-result-banner bad" }, dataWarnings.join("\uFF1B")) : null,
    providerList.length > 1 ? h(
      Field,
      { key: "provider-select", label: "\u5F53\u524D\u751F\u56FE Provider", hint: "\u5207\u6362\u540E\u4FDD\u5B58\u5373\u6210\u4E3A\u521B\u4F5C\u53F0\u9ED8\u8BA4\u4F7F\u7528\u7684 Provider\uFF1B\u6BCF\u4E2A Provider \u7684\u914D\u7F6E\u72EC\u7ACB\u4FDD\u5B58" },
      h("select", {
        className: "iwb-input",
        value: draft.providerId,
        onChange: function(e) {
          switchProvider(e.target.value);
        }
      }, providerList.map(function(p) {
        return h("option", { key: p.id, value: p.id }, p.label || p.id);
      }))
    ) : null,
    h("div", { key: "provider", className: "iwb-provider-card" }, [
      h("div", { key: "ic", className: "iwb-provider-icon" }, h(Icon, { name: "sparkles", size: 18 })),
      h("div", { key: "tx" }, [
        h("div", { key: "t", className: "iwb-provider-title" }, currentProvider.label || draft.providerId),
        h("div", { key: "d", className: "iwb-provider-desc" }, currentProvider.description || "\u901A\u8FC7\u7EDF\u4E00 Provider \u63A5\u53E3\u63A5\u5165\u751F\u56FE\u6A21\u578B\u3002")
      ])
    ]),
    h("div", { key: "grid", className: "iwb-config-grid iwb-config-grid-basic" }, [
      h(
        Field,
        { key: "key", label: "API Key", hint: draft.keySource === "dsh-credentials" ? `\u5F53\u524D\u4F7F\u7528 DSH \u51ED\u636E\u5B58\u50A8 ${apiKeyEnvName}\uFF08${draft.keyHint}\uFF09\uFF1B\u586B\u5199\u65B0 Key \u4F1A\u5199\u5165 DSH \u51ED\u636E\u5B58\u50A8` : draft.keySource === "env" ? `\u5F53\u524D\u8BFB\u53D6\u73AF\u5883\u53D8\u91CF ${apiKeyEnvName}\uFF08${draft.keyHint}\uFF09\uFF1B\u586B\u5199 Key \u4F1A\u4FDD\u5B58\u5230 DSH \u51ED\u636E\u5B58\u50A8\u6216\u672C\u5730\u914D\u7F6E` : draft.hasKey ? `\u5DF2\u4FDD\u5B58 ${draft.keyHint}\uFF0C\u7559\u7A7A\u4FDD\u6301\u4E0D\u53D8\uFF1B\u8F93\u5165\u65B0 Key \u4F1A\u8986\u76D6` : `\u586B\u5199\u5BF9\u5E94\u670D\u52A1\u5546\u7684 API Key\uFF0C\u6216\u8BBE\u7F6E\u73AF\u5883\u53D8\u91CF ${apiKeyEnvName}` },
        h("input", {
          type: "password",
          autoComplete: "off",
          className: "iwb-input",
          value: draft.apiKey,
          disabled: !!draft.clearKey,
          placeholder: draft.hasKey ? "\u7559\u7A7A\u4FDD\u6301\u4E0D\u53D8" : "\u8F93\u5165 " + (currentProvider.label || "Provider") + " API Key",
          onChange: function(e) {
            update("apiKey", e.target.value);
          }
        })
      ),
      h("label", { key: "clear", className: "iwb-check-row" }, [
        h("input", { key: "i", type: "checkbox", checked: !!draft.clearKey, onChange: function(e) {
          update("clearKey", e.target.checked);
        } }),
        h("span", { key: "t" }, "\u6E05\u9664\u5DF2\u4FDD\u5B58\u7684 API Key")
      ])
    ].concat(basicProviderKeys.map(function(k) {
      return renderProviderField(k);
    }))),
    h("details", { key: "adv-conn", className: "iwb-config-section" }, [
      h("summary", { key: "s" }, "\u9AD8\u7EA7\u8FDE\u63A5\u8BBE\u7F6E"),
      h("div", { key: "g", className: "iwb-config-grid iwb-config-grid-inner" }, advancedProviderKeys.length ? advancedProviderKeys.map(function(k) {
        return renderProviderField(k);
      }) : [h("div", { key: "none", className: "iwb-foot-note" }, "\u5F53\u524D Provider \u6CA1\u6709\u989D\u5916\u8FDE\u63A5\u8BBE\u7F6E")])
    ]),
    h("details", { key: "adv-gen", className: "iwb-config-section" }, [
      h("summary", { key: "s" }, "\u9ED8\u8BA4\u751F\u6210\u53C2\u6570"),
      h("div", { key: "g", className: "iwb-config-grid iwb-config-grid-inner" }, [
        h(
          Field,
          { key: "res", label: "\u9ED8\u8BA4\u5206\u8FA8\u7387" },
          h(
            "select",
            { className: "iwb-input", value: draft.resolution, onChange: function(e) {
              update("resolution", e.target.value);
            } },
            capResolutions.map(function(r) {
              return h("option", { key: r, value: r }, r);
            })
          )
        ),
        h(
          Field,
          { key: "asp", label: "\u9ED8\u8BA4\u753B\u5E45" },
          h("div", { className: "iwb-aspect-grid" }, capAspects.map(function(a) {
            const box = aspectBox(a);
            return h("button", {
              key: a,
              type: "button",
              className: cx("iwb-aspect-btn", draft.aspect === a && "active"),
              "aria-pressed": draft.aspect === a,
              title: a + " \xB7 " + (ASPECT_LABELS[a] || a),
              onClick: function() {
                update("aspect", a);
              }
            }, [
              h(
                "span",
                { key: "sh", className: "iwb-aspect-shape-wrap" },
                h("span", { key: "s", className: "iwb-aspect-shape", style: { width: box.width + "px", height: box.height + "px" } })
              ),
              h("span", { key: "l", className: "iwb-aspect-label" }, a)
            ]);
          }))
        ),
        h(
          Field,
          { key: "fmt", label: "\u8F93\u51FA\u683C\u5F0F" },
          h(
            "select",
            { className: "iwb-input", value: draft.outputFormat, onChange: function(e) {
              update("outputFormat", e.target.value);
            } },
            capFormats.map(function(f) {
              return h("option", { key: f, value: f }, String(f).toUpperCase());
            })
          )
        ),
        h(
          Field,
          { key: "bg", label: "\u80CC\u666F\u7C7B\u578B", hint: "\u900F\u660E\u80CC\u666F\u5FC5\u987B\u4F7F\u7528 PNG\uFF1B\u662F\u5426\u652F\u6301\u53D6\u51B3\u4E8E\u5F53\u524D Provider" },
          h(
            "select",
            { className: "iwb-input", value: draft.background, onChange: function(e) {
              update("background", e.target.value);
            } },
            usableBackgrounds.map(function(b) {
              const label = b === "transparent" ? "\u900F\u660E\u80CC\u666F" : b === "auto" ? "\u81EA\u52A8\u5224\u65AD" : "\u4E0D\u900F\u660E\u80CC\u666F";
              return h("option", { key: b, value: b }, label);
            })
          )
        ),
        h(
          Field,
          { key: "watermark", label: "\u6C34\u5370" },
          h(
            "select",
            { className: "iwb-input", value: draft.watermark ? "1" : "0", onChange: function(e) {
              update("watermark", e.target.value === "1");
            } },
            [["1", "\u6DFB\u52A0\u6C34\u5370"], ["0", "\u4E0D\u6DFB\u52A0\u6C34\u5370"]].map(function(x) {
              return h("option", { key: x[0], value: x[0] }, x[1]);
            })
          )
        ),
        h(
          Field,
          { key: "maxc", label: "\u5B9E\u9645\u63D0\u793A\u8BCD\u4E0A\u9650\uFF08\u5B57\uFF09", hint: "\u5B8C\u6574\u63D0\u793A\u8BCD\u8D85\u51FA\u65F6\u81EA\u52A8\u538B\u7F29\u4E3A\u7CBE\u7B80\u7248\u53D1\u9001" },
          h("input", { type: "number", min: 100, max: 2e3, className: "iwb-input", value: draft.promptMaxChars, onChange: function(e) {
            update("promptMaxChars", e.target.value);
          } })
        ),
        h(
          Field,
          { key: "comp", label: "\u63D0\u793A\u8BCD\u538B\u7F29" },
          h(
            "select",
            { className: "iwb-input", value: draft.compactPrompt ? "1" : "0", onChange: function(e) {
              update("compactPrompt", e.target.value === "1");
            } },
            [["1", "\u5F00\u542F\uFF08\u63A8\u8350\uFF09"], ["0", "\u5173\u95ED\uFF0C\u5B8C\u6574\u53D1\u9001"]].map(function(x) {
              return h("option", { key: x[0], value: x[0] }, x[1]);
            })
          )
        ),
        h(
          Field,
          { key: "agent-confirm", label: "Agent \u751F\u56FE\u4E8C\u6B21\u786E\u8BA4", hint: "\u5F00\u542F\u540E\uFF0C\u5BF9\u8BDD\u91CC\u7684 image_generate\u3001role_manage \u751F\u6210/\u4E00\u81F4\u6027\u3001asset_manage \u63D0\u53D6\u548C image_batch_generate \u4F1A\u5148\u8FD4\u56DE\u63D0\u793A\u8BCD\u9884\u89C8\u4E0E\u786E\u8BA4\u4EE4\u724C\uFF1B\u4F60\u540C\u610F\u540E\u518D\u4F20\u5165 confirmToken \u624D\u4F1A\u751F\u6210\u3002\u9ED8\u8BA4\u5F00\u542F" },
          h(
            "select",
            { className: "iwb-input", value: draft.agentConfirmBeforeGenerate ? "1" : "0", onChange: function(e) {
              update("agentConfirmBeforeGenerate", e.target.value === "1");
            } },
            [["1", "\u9700\u8981\u5148\u786E\u8BA4\u63D0\u793A\u8BCD\uFF08\u9ED8\u8BA4\uFF09"], ["0", "\u76F4\u63A5\u751F\u6210\uFF08\u5173\u95ED\u786E\u8BA4\uFF09"]].map(function(x) {
              return h("option", { key: x[0], value: x[0] }, x[1]);
            })
          )
        ),
        h(
          Field,
          { key: "auto-review", label: "\u751F\u6210\u540E\u81EA\u52A8 AI \u8BC4\u56FE", hint: "\u5F00\u542F\u540E\uFF0C\u751F\u6210\u4EFB\u52A1\u5B8C\u6210\u4F1A\u628A\u6210\u529F\u56FE\u7247\u6392\u5165\u6279\u91CF\u8BC4\u56FE\u961F\u5217\uFF08\u4F7F\u7528 DSH \u5F53\u524D\u89C6\u89C9\u6A21\u578B\uFF1B\u4E0D\u8C03\u7528\u751F\u56FE\u6A21\u578B\uFF0C\u9ED8\u8BA4\u5173\u95ED\uFF09" },
          h(
            "select",
            { className: "iwb-input", value: draft.autoReviewAfterGenerate ? "1" : "0", onChange: function(e) {
              update("autoReviewAfterGenerate", e.target.value === "1");
            } },
            [["0", "\u5173\u95ED\uFF08\u9ED8\u8BA4\uFF09"], ["1", "\u751F\u6210\u5B8C\u6210\u540E\u81EA\u52A8\u8BC4\u56FE"]].map(function(x) {
              return h("option", { key: x[0], value: x[0] }, x[1]);
            })
          )
        ),
        h(
          Field,
          { key: "safety", label: "safety_identifier\uFF08\u53EF\u9009\uFF09", hint: "\u6309\u670D\u52A1\u5546\u6587\u6863\u7528\u4E8E\u5B89\u5168\u6807\u8BC6\uFF0C\u901A\u5E38\u7559\u7A7A" },
          h("input", { type: "text", className: "iwb-input", value: draft.safetyIdentifier, onChange: function(e) {
            update("safetyIdentifier", e.target.value);
          } })
        )
      ])
    ]),
    storageDraft ? h("details", { key: "storage", className: "iwb-config-section" }, [
      h("summary", { key: "s" }, "\u5B58\u50A8\u4F4D\u7F6E\uFF08\u6570\u636E\u6839\u76EE\u5F55 / \u7D20\u6750\u5E93 / \u751F\u6210\u56FE\u7247\uFF09"),
      h("div", { key: "body", className: "iwb-storage-body" }, [
        h("div", { key: "head", className: "iwb-storage-head" }, [
          h("div", { key: "t", className: "iwb-storage-title" }, "\u5B58\u50A8\u4F4D\u7F6E"),
          h("div", { key: "s", className: "iwb-storage-source" }, storageSourceLabel(storageDraft.current))
        ]),
        h("div", { key: "hint", className: "iwb-storage-hint" }, storageDraft.current && storageDraft.current.source === "env" ? "\u5F53\u524D\u7531\u73AF\u5883\u53D8\u91CF " + storageDraft.current.envName + " \u63A7\u5236\uFF1B\u5982\u9700\u5728\u9875\u9762\u4FEE\u6539\uFF0C\u8BF7\u5148\u79FB\u9664\u8BE5\u73AF\u5883\u53D8\u91CF\u5E76\u91CD\u542F DSH\u3002" : "\u4FEE\u6539\u540E\u672C\u5730\u7D20\u6750\u3001\u751F\u6210\u56FE\u7247\u3001\u89D2\u8272\u5E93\u3001\u5386\u53F2\u4E0E\u914D\u7F6E\u4F1A\u4F7F\u7528\u65B0\u4F4D\u7F6E\uFF1B\u7D20\u6750\u5E93 / \u751F\u6210\u56FE\u7247\u76EE\u5F55\u7559\u7A7A\u5219\u8DDF\u968F\u6570\u636E\u6839\u76EE\u5F55\u3002"),
        h("div", { key: "grid", className: "iwb-storage-grid" }, [
          h(
            Field,
            { key: "root", label: "\u6570\u636E\u6839\u76EE\u5F55", hint: "\u9ED8\u8BA4 " + (storageDraft.defaultRoot || storageDraft.current.defaultRoot || "") },
            h("input", {
              type: "text",
              className: "iwb-input",
              value: storageDraft.root,
              disabled: !storageDraft.current.controllable,
              onChange: function(e) {
                updateStorage("root", e.target.value);
              }
            })
          ),
          h(
            Field,
            { key: "lib", label: "\u672C\u5730\u7D20\u6750\u5E93\u76EE\u5F55", hint: "\u7559\u7A7A = \u6570\u636E\u6839\u76EE\u5F55/library" },
            h("input", {
              type: "text",
              className: "iwb-input",
              value: storageDraft.libraryDir,
              disabled: !storageDraft.current.controllable,
              placeholder: "\u7559\u7A7A\u4F7F\u7528\u9ED8\u8BA4\u4F4D\u7F6E",
              onChange: function(e) {
                updateStorage("libraryDir", e.target.value);
              }
            })
          ),
          h(
            Field,
            { key: "out", label: "\u751F\u6210\u56FE\u7247\u76EE\u5F55", hint: "\u7559\u7A7A = \u6570\u636E\u6839\u76EE\u5F55/outputs" },
            h("input", {
              type: "text",
              className: "iwb-input",
              value: storageDraft.outputsDir,
              disabled: !storageDraft.current.controllable,
              placeholder: "\u7559\u7A7A\u4F7F\u7528\u9ED8\u8BA4\u4F4D\u7F6E",
              onChange: function(e) {
                updateStorage("outputsDir", e.target.value);
              }
            })
          )
        ]),
        h("div", { key: "cur", className: "iwb-storage-current" }, "\u5F53\u524D\u751F\u6548\uFF1A\u7D20\u6750 " + (storageDraft.current.libraryRoot || "") + " \xB7 \u56FE\u7247 " + (storageDraft.current.outputsRoot || "")),
        storageDraft.stats ? h("div", { key: "stats", className: "iwb-storage-stats" }, [
          h("span", { key: "lib" }, "\u7D20\u6750\u5E93 " + formatBytes(storageDraft.stats.library && storageDraft.stats.library.bytes)),
          h("span", { key: "out" }, "\u751F\u6210\u56FE\u7247 " + formatBytes(storageDraft.stats.outputs && storageDraft.stats.outputs.bytes)),
          h("span", { key: "wb" }, "\u5DE5\u4F5C\u53F0 " + formatBytes(storageDraft.stats.workbench && storageDraft.stats.workbench.bytes)),
          h("span", { key: "tmp" }, "\u4E34\u65F6\u6587\u4EF6 " + formatBytes(storageDraft.stats.tmp && storageDraft.stats.tmp.bytes)),
          h("span", { key: "trash" }, "\u56DE\u6536\u7AD9 " + formatBytes(
            (storageDraft.stats.trash && storageDraft.stats.trash.library && storageDraft.stats.trash.library.bytes || 0) + (storageDraft.stats.trash && storageDraft.stats.trash.roles && storageDraft.stats.trash.roles.bytes || 0) + (storageDraft.stats.trash && storageDraft.stats.trash.history && storageDraft.stats.trash.history.bytes || 0)
          ))
        ]) : null,
        h("label", { key: "mig", className: "iwb-check-row" }, [
          h("input", {
            key: "i",
            type: "checkbox",
            checked: !!storageDraft.migrate,
            disabled: !storageDraft.current.controllable,
            onChange: function(e) {
              updateStorage("migrate", e.target.checked);
            }
          }),
          h("span", { key: "t" }, "\u8FC1\u79FB\u73B0\u6709\u6570\u636E\u5230\u65B0\u4F4D\u7F6E\uFF08\u5148\u590D\u5236\u6821\u9A8C\uFF0C\u5168\u90E8\u6210\u529F\u540E\u518D\u5207\u6362\uFF1B\u76EE\u6807\u76EE\u5F55\u9700\u4E3A\u7A7A\uFF1B\u4E0D\u52FE\u9009\u5219\u76F4\u63A5\u4F7F\u7528\u65B0\u4F4D\u7F6E\uFF09")
        ]),
        h("div", { key: "actions", className: "iwb-row" }, [
          h("button", { key: "def", type: "button", className: "iwb-btn", disabled: !storageDraft.current.controllable || storageSaving, onClick: resetStorageDefaults }, "\u586B\u5165\u9ED8\u8BA4\u8DEF\u5F84"),
          h("button", { key: "save", type: "button", className: "iwb-btn", disabled: !storageDraft.current.controllable || storageSaving, onClick: saveStorage }, storageSaving ? "\u5E94\u7528\u4E2D\u2026" : "\u5E94\u7528\u5B58\u50A8\u4F4D\u7F6E")
        ]),
        h("input", {
          key: "backup-file",
          ref: backupInputRef,
          type: "file",
          accept: ".zip,application/zip",
          style: { display: "none" },
          onChange: function(ev) {
            const file = ev.target.files && ev.target.files[0];
            ev.target.value = "";
            if (file) importBackupFile(file);
          }
        }),
        h("div", { key: "maint", className: "iwb-row", style: { flexWrap: "wrap" } }, [
          h("button", { key: "backup", type: "button", className: "iwb-btn small", disabled: backupBusy, onClick: function() {
            exportBackup(false);
          } }, backupBusy ? "\u5BFC\u51FA\u4E2D\u2026" : "\u5BFC\u51FA\u6807\u51C6\u5907\u4EFD\uFF08ZIP\uFF09"),
          h("button", { key: "backup-full", type: "button", className: "iwb-btn small", disabled: backupBusy, onClick: function() {
            exportBackup(true);
          } }, backupBusy ? "\u5BFC\u51FA\u4E2D\u2026" : "\u5BFC\u51FA\u5B8C\u6574\u5907\u4EFD\uFF08\u542B\u56FE\u7247 / \u5386\u53F2\uFF09"),
          h("button", { key: "import", type: "button", className: "iwb-btn small", disabled: importBusy, onClick: function() {
            if (backupInputRef.current) backupInputRef.current.click();
          } }, importBusy ? "\u5BFC\u5165\u4E2D\u2026" : "\u5BFC\u5165\u5907\u4EFD\uFF08ZIP\uFF09"),
          h("button", { key: "clean", type: "button", className: "iwb-btn small", disabled: !!cleanupBusy, onClick: function() {
            runCleanup("expired");
          } }, cleanupBusy === "expired" ? "\u6E05\u7406\u4E2D\u2026" : "\u6E05\u7406\u8FC7\u671F\u6587\u4EF6"),
          h("button", {
            key: "empty",
            type: "button",
            className: cx("iwb-btn small", cleanupArmed && "danger confirm"),
            disabled: !!cleanupBusy,
            onClick: function() {
              if (!cleanupArmed) {
                setCleanupArmed(true);
                return;
              }
              setCleanupArmed(false);
              runCleanup("all");
            }
          }, cleanupArmed ? "\u786E\u8BA4\u6E05\u7A7A\u56DE\u6536\u7AD9" : "\u6E05\u7A7A\u56DE\u6536\u7AD9")
        ]),
        h("div", { key: "retention", className: "iwb-row", style: { flexWrap: "wrap", alignItems: "flex-end" } }, [
          h("label", { key: "h", style: { display: "flex", flexDirection: "column", gap: 4 } }, [
            h("span", { key: "l" }, "\u5386\u53F2\u4FDD\u7559\u5929\u6570"),
            h("input", {
              key: "i",
              type: "number",
              min: 1,
              max: 3650,
              className: "iwb-input",
              style: { width: 110 },
              value: historyDays,
              placeholder: "\u4E0D\u6E05\u7406",
              onChange: function(e) {
                setHistoryDays(e.target.value);
                setRetentionArmed(false);
              }
            })
          ]),
          h("label", { key: "t", style: { display: "flex", flexDirection: "column", gap: 4 } }, [
            h("span", { key: "l" }, "\u4EFB\u52A1\u4FDD\u7559\u5929\u6570"),
            h("input", {
              key: "i",
              type: "number",
              min: 1,
              max: 3650,
              className: "iwb-input",
              style: { width: 110 },
              value: tasksDays,
              placeholder: "\u4E0D\u6E05\u7406",
              onChange: function(e) {
                setTasksDays(e.target.value);
                setRetentionArmed(false);
              }
            })
          ]),
          h("button", {
            key: "go",
            type: "button",
            className: cx("iwb-btn small", retentionArmed && "danger confirm"),
            disabled: !!busy,
            onClick: runRetentionCleanup
          }, retentionArmed ? "\u786E\u8BA4\u6E05\u7406\u65E7\u5386\u53F2/\u4EFB\u52A1" : "\u6E05\u7406\u65E7\u5386\u53F2/\u4EFB\u52A1")
        ]),
        h("div", { key: "maint-hint", className: "iwb-storage-hint" }, "\u6807\u51C6\u5907\u4EFD\u5305\u542B\u89D2\u8272\u5E93\u3001\u7D20\u6750\u5E93\u3001\u9879\u76EE / \u6A21\u677F\u4E0E\u8131\u654F\u914D\u7F6E\uFF1B\u5B8C\u6574\u5907\u4EFD\u989D\u5916\u5305\u542B\u751F\u6210\u56FE\u7247\uFF08outputs\uFF09\u4E0E\u5386\u53F2\u8BB0\u5F55\uFF08history.jsonl\uFF09\uFF1B\u4E24\u8005\u5747\u4E0D\u542B API Key\u3002\u5BFC\u5165\u65F6\u51B2\u7A81\u7684\u89D2\u8272/\u7D20\u6750\u4F1A\u81EA\u52A8\u6539\u540D\u5408\u5E76\uFF0C\u5DF2\u6709 API Key \u4E0D\u4F1A\u88AB\u8986\u76D6\u3002\u6E05\u7406\u4F1A\u5220\u9664 24 \u5C0F\u65F6\u524D\u7684\u4E34\u65F6\u53C2\u8003\u56FE\u4E0E 30 \u5929\u524D\u7684\u56DE\u6536\u7AD9\u6761\u76EE\uFF0C\u6E05\u7A7A\u56DE\u6536\u7AD9\u4F1A\u5F7B\u5E95\u5220\u9664\u6240\u6709\u56DE\u6536\u7AD9\u5185\u5BB9\u3002\u65E7\u5386\u53F2/\u4EFB\u52A1\u6E05\u7406\u9ED8\u8BA4\u4FDD\u7559\u6536\u85CF\u4E0E\u8FD0\u884C\u4E2D\u7684\u8BB0\u5F55\u3002"),
        storageResult ? h("div", { key: "sres", className: cx("iwb-result-banner", storageResult.ok ? "ok" : "bad") }, storageResult.message) : null
      ])
    ]) : null,
    h("div", { key: "probe", className: "iwb-probe-row" }, [
      h("label", { key: "l", className: "iwb-check-row" }, [
        h("input", { key: "i", type: "checkbox", checked: !!draft.probe, onChange: function(e) {
          update("probe", e.target.checked);
        } }),
        h("span", { key: "t" }, "\u771F\u5B9E\u751F\u6210\u6D4B\u8BD5\u56FE\uFF08\u4F1A\u8C03\u7528\u5F53\u524D Provider\uFF0C\u4F1A\u8BA1\u8D39\uFF09")
      ])
    ]),
    result ? h("div", { key: "res", className: cx("iwb-result-banner", result.ok ? "ok" : "bad") }, result.message || (result.ok ? "\u901A\u8FC7" : "\u672A\u901A\u8FC7")) : null
  ]);
  return h(React.Fragment, null, [
    h(
      "div",
      { key: "modal", className: "iwb-modal-overlay", onMouseDown: function(e) {
        if (e.target === e.currentTarget) onClose();
      } },
      h(
        "div",
        { className: "iwb-modal", ref: dialogRef, tabIndex: -1, role: "dialog", "aria-modal": true, "aria-labelledby": "iwb-config-title" },
        h("div", { className: "iwb-modal-head" }, [
          h("div", { key: "t" }, [h("div", { key: "a", id: "iwb-config-title", className: "iwb-modal-title" }, "\u6A21\u578B\u8BBE\u7F6E"), h("div", { key: "b", className: "iwb-modal-sub" }, "\u914D\u7F6E\u4EC5\u4FDD\u5B58\u5728\u672C\u673A\uFF1BAPI Key \u4E0D\u4F1A\u8FD4\u56DE\u7ED9\u9875\u9762")]),
          h("button", { key: "x", type: "button", className: "iwb-icon-btn", onClick: onClose, title: "\u5173\u95ED", "aria-label": "\u5173\u95ED\u6A21\u578B\u8BBE\u7F6E" }, h(Icon, { name: "x", size: 18 }))
        ]),
        body,
        h("div", { className: "iwb-modal-foot" }, [
          h("div", { key: "left", className: "iwb-foot-note" }, (currentProvider.label || "\u5F53\u524D Provider") + " \u6700\u591A " + (cap.maxRefs || 10) + " \u5F20\u53C2\u8003\u56FE" + (cap.supportsTransparent === false ? "\uFF1B\u4E0D\u652F\u6301\u900F\u660E\u80CC\u666F" : "\uFF1B\u900F\u660E\u80CC\u666F\u5FC5\u987B PNG")),
          h("div", { key: "actions", className: "iwb-row" }, [
            h("button", { key: "pref", type: "button", className: "iwb-btn", onClick: function() {
              setShowPreferences(true);
            } }, "\u5168\u5C40\u521B\u4F5C\u504F\u597D"),
            h("button", { key: "budget", type: "button", className: "iwb-btn", onClick: function() {
              setShowBudget(true);
            } }, "\u9884\u7B97\u4E0E\u6D88\u8D39"),
            h(
              "button",
              { key: "test", type: "button", className: "iwb-btn", disabled: !draft || testing, onClick: function() {
                validate(!!(draft && draft.probe));
              } },
              testing ? "\u6D4B\u8BD5\u4E2D\u2026" : draft && draft.probe ? "\u771F\u5B9E\u6D4B\u8BD5\u8FDE\u63A5" : "\u6821\u9A8C\u914D\u7F6E"
            ),
            h(
              "button",
              { key: "save", type: "button", className: "iwb-btn primary", disabled: !draft || saving, onClick: save },
              saving ? "\u4FDD\u5B58\u4E2D\u2026" : "\u4FDD\u5B58\u914D\u7F6E"
            )
          ])
        ])
      )
    ),
    showPreferences ? h(PreferencesModal, {
      key: "preferences",
      open: true,
      toast,
      onClose: function() {
        setShowPreferences(false);
      }
    }) : null,
    showBudget ? h(BudgetModal, {
      key: "budget",
      open: true,
      toast,
      sessionId: props.sessionId || "",
      projectId: props.projectId || "",
      onClose: function() {
        setShowBudget(false);
      }
    }) : null
  ]);
}

// src/client/session.js
var composerState = { pending: null, busy: false, ctx: null };
function clientService(name2) {
  const ctx = composerState.ctx;
  if (!ctx) return null;
  try {
    if (typeof ctx.get === "function") return ctx.get(name2) || null;
    return ctx[name2] || null;
  } catch (e) {
    return null;
  }
}
function sessionJobKey(baseKey, sessionId) {
  const sid = String(sessionId || "");
  return sid ? baseKey + ":" + sid : baseKey;
}
var mainWorkbenchIntent = {
  action: "",
  record: null,
  listeners: /* @__PURE__ */ new Set(),
  set: function(action, record) {
    this.action = action;
    this.record = record;
    this.listeners.forEach(function(fn) {
      try {
        fn();
      } catch (e) {
      }
    });
  },
  take: function() {
    if (!this.record) return null;
    const intent = { action: this.action, record: this.record };
    this.action = "";
    this.record = null;
    return intent;
  }
};
var sessionContextStore = {
  contexts: /* @__PURE__ */ new Map(),
  preferredSessionId: "",
  set: function(sessionId, payload) {
    const key = String(sessionId || "");
    if (!key) return;
    if (!this.contexts.has(key) && this.contexts.size >= 40) {
      const oldest = this.contexts.keys().next().value;
      if (oldest !== void 0) this.contexts.delete(oldest);
    }
    this.contexts.set(key, payload);
  },
  get: function(sessionId) {
    const key = String(sessionId || "");
    return key ? this.contexts.get(key) || null : null;
  },
  setPreferred: function(sessionId) {
    this.preferredSessionId = sessionId ? String(sessionId) : "";
  }
};
function resolveActiveSessionId() {
  try {
    const uiWorkspace = clientService("uiWorkspace");
    const selection = uiWorkspace && uiWorkspace.selection;
    const snap = selection && typeof selection.getSnapshot === "function" ? selection.getSnapshot() : null;
    if (snap && snap.sessionId) return String(snap.sessionId);
  } catch (e) {
  }
  try {
    const uiSession = clientService("uiSession");
    const current = uiSession && uiSession.adapter && uiSession.adapter.current;
    const snap = current && typeof current.getSnapshot === "function" ? current.getSnapshot() : null;
    const id = snap && (snap.key || snap.value && snap.value.sessionId);
    if (id) return String(id);
  } catch (e) {
  }
  if (sessionContextStore.preferredSessionId) return sessionContextStore.preferredSessionId;
  return "";
}
function currentSessionIdForFill() {
  const resolved = resolveActiveSessionId();
  if (resolved) return resolved;
  const sessions = clientService("sessions");
  try {
    const list = sessions && sessions.list && typeof sessions.list.getSnapshot === "function" ? sessions.list.getSnapshot() : null;
    const ids = list && Array.isArray(list.ids) ? list.ids : [];
    for (let i = 0; i < ids.length; i++) {
      const row = list.byId && list.byId[ids[i]];
      if (row && row.retainedBy && Number(row.retainedBy.mainView) > 0) return String(ids[i]);
    }
  } catch (e) {
  }
  return "";
}
function useActiveSessionId() {
  const [sessionId, setSessionId] = useState(function() {
    return resolveActiveSessionId();
  });
  useEffect(function() {
    const offs = [];
    function refresh() {
      setSessionId(function(prev) {
        const next = resolveActiveSessionId();
        return prev === next ? prev : next;
      });
    }
    try {
      const uiWorkspace = clientService("uiWorkspace");
      const selection = uiWorkspace && uiWorkspace.selection;
      if (selection && typeof selection.subscribe === "function") {
        const off = selection.subscribe(refresh);
        if (typeof off === "function") offs.push(off);
      }
    } catch (e) {
    }
    try {
      const uiSession = clientService("uiSession");
      const current = uiSession && uiSession.adapter && uiSession.adapter.current;
      if (current && typeof current.subscribe === "function") {
        const off = current.subscribe(refresh);
        if (typeof off === "function") offs.push(off);
      }
    } catch (e) {
    }
    refresh();
    return function() {
      offs.forEach(function(off) {
        try {
          off();
        } catch (e) {
        }
      });
    };
  }, []);
  return sessionId;
}
function SessionWorkbenchBridge(props) {
  const sessionId = props && props.sessionId ? String(props.sessionId) : "";
  useEffect(function() {
    if (!sessionId) return void 0;
    sessionContextStore.setPreferred(sessionId);
    const payload = sessionContextStore.get(sessionId);
    if (payload) {
      try {
        const body = Object.assign({ sessionId }, payload);
        if (!Object.prototype.hasOwnProperty.call(body, "baseDraftRevision")) {
          body.baseDraftRevision = Number(payload.draftRevision) || 0;
        }
        apiPost("/context", body).catch(function() {
        });
      } catch (e) {
      }
    }
    return function() {
      if (sessionContextStore.preferredSessionId === sessionId) sessionContextStore.preferredSessionId = "";
    };
  }, [sessionId]);
  return null;
}
async function performFormalFill(pending) {
  const uiWorkspace = clientService("uiWorkspace");
  const sessions = clientService("sessions");
  const conversation = clientService("conversation");
  const text = String(pending && pending.text || "");
  const specs = pending && Array.isArray(pending.fileSpecs) ? pending.fileSpecs : [];
  if (!text && !specs.length) return null;
  const sessionId = currentSessionIdForFill();
  if (sessionId && sessions && conversation && typeof sessions.binding === "function") {
    let input = null;
    try {
      const binding = sessions.binding(sessionId);
      if (binding && binding.ctx && conversation.input && typeof conversation.input.for === "function") {
        input = conversation.input.for(binding.ctx);
      }
    } catch (e) {
      input = null;
    }
    if (input) {
      const files = [];
      for (let i = 0; i < specs.length; i++) {
        try {
          files.push(await fetchPathAsFile(specs[i]));
        } catch (e) {
        }
      }
      if (files.length) {
        if (typeof conversation.createDrafts !== "function" || typeof input.addAttachments !== "function") return null;
        const drafts = conversation.createDrafts(sessionId, files, true);
        const ids = (Array.isArray(drafts) ? drafts : []).map(function(d) {
          return d && d.id;
        }).filter(Boolean);
        if (!ids.length || !input.addAttachments(ids)) return null;
      }
      if (text) {
        if (typeof input.setDraft !== "function") return null;
        input.setDraft(text);
      }
      if (typeof input.focus === "function") {
        try {
          input.focus();
        } catch (e) {
        }
      }
      return { files: files.length, sessionId, formal: true };
    }
  }
  if (!specs.length && uiWorkspace && typeof uiWorkspace.startSession === "function") {
    try {
      uiWorkspace.startSession(void 0, { prompt: text, whenDraftExists: "replace" });
      return { files: 0, sessionId: "", formal: true };
    } catch (e) {
    }
  }
  return null;
}
function findComposerInput() {
  const ce = document.querySelector("[data-composer-card] [data-composer-input]") || document.querySelector("[data-composer-input]");
  if (ce && (ce.isContentEditable || ce.getAttribute("contenteditable") === "true")) return { kind: "lexical", el: ce };
  const ta = document.querySelector("[data-composer-card] textarea") || document.querySelector('[data-slot="conversation.input"] textarea');
  if (ta) return { kind: "textarea", el: ta };
  return null;
}
function composerAttachmentCount() {
  return document.querySelectorAll('[data-slot="conversation.input.attachments"] img').length;
}
function composerAttachmentNames() {
  return new Set(Array.from(document.querySelectorAll('[data-slot="conversation.input.attachments"] img')).map(function(i) {
    return i.alt || "";
  }));
}
function sleepMs(ms) {
  return new Promise(function(resolve) {
    setTimeout(resolve, ms);
  });
}
async function waitUntil(cond, timeoutMs) {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    if (cond()) return true;
    await sleepMs(100);
  }
  return cond();
}
function normComposerText(s) {
  return String(s || "").replace(/\u200b/g, "").replace(/\u00a0/g, " ").trim();
}
async function setComposerText(text, append) {
  const target = findComposerInput();
  if (!target) throw new Error("\u6CA1\u6709\u627E\u5230 DSH \u5BF9\u8BDD\u8F93\u5165\u6846");
  if (target.kind === "textarea") {
    const ta = target.el;
    const current = ta.value || "";
    const next2 = append && current.trim() ? current.replace(/\s+$/, "") + "\n" + text : text;
    ta.focus();
    try {
      const desc = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value");
      if (desc && desc.set) desc.set.call(ta, next2);
      else ta.value = next2;
    } catch (e) {
      ta.value = next2;
    }
    ta.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
    ta.dispatchEvent(new Event("change", { bubbles: true }));
    return;
  }
  const el = target.el;
  const cur = normComposerText(el.innerText);
  const next = append && cur ? cur + "\n" + text : text;
  const probe = normComposerText(next).slice(0, 6);
  el.focus();
  await sleepMs(70);
  try {
    document.execCommand("selectAll");
  } catch (e) {
  }
  await sleepMs(160);
  const dt = new DataTransfer();
  dt.setData("text/plain", next);
  try {
    el.dispatchEvent(new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: dt }));
  } catch (e) {
  }
  await sleepMs(180);
  if (probe && normComposerText(el.innerText).includes(probe)) return;
  try {
    el.dispatchEvent(new InputEvent("beforeinput", { bubbles: true, cancelable: true, inputType: "insertFromPaste", dataTransfer: dt }));
  } catch (e) {
  }
  await sleepMs(180);
  if (probe && normComposerText(el.innerText).includes(probe)) return;
  try {
    document.execCommand("insertText", false, next);
  } catch (e) {
  }
  await sleepMs(150);
  if (probe && !normComposerText(el.innerText).includes(probe)) {
    throw new Error("\u8F93\u5165\u6846\u672A\u63A5\u53D7\u6587\u5B57\uFF0C\u8BF7\u624B\u52A8\u7C98\u8D34\u63D0\u793A\u8BCD");
  }
}
function makeFileDataTransfer(files) {
  const dt = new DataTransfer();
  files.forEach(function(f) {
    dt.items.add(f);
  });
  return dt;
}
async function attachFilesToComposer(files) {
  if (!files || files.length === 0) return "none";
  const target = findComposerInput();
  if (!target) throw new Error("\u6CA1\u6709\u627E\u5230 DSH \u5BF9\u8BDD\u8F93\u5165\u6846");
  const editor = target.el;
  const existing = composerAttachmentNames();
  const fresh = files.filter(function(f) {
    return !existing.has(f.name);
  });
  if (!fresh.length) return "existing";
  const before = composerAttachmentCount();
  const fileInput = document.querySelector('[data-composer-card] input[type="file"]');
  if (fileInput && sameFileInputUsable(fileInput)) {
    try {
      const dt = makeFileDataTransfer(fresh);
      fileInput.files = dt.files;
      fileInput.dispatchEvent(new Event("input", { bubbles: true, composed: true }));
      fileInput.dispatchEvent(new Event("change", { bubbles: true, composed: true }));
      if (await waitUntil(function() {
        return composerAttachmentCount() > before;
      }, 2200)) return "file";
    } catch (e) {
    }
  }
  const tryDrop = async function(dropTarget) {
    const dt = makeFileDataTransfer(fresh);
    const opts = { bubbles: true, cancelable: true, dataTransfer: dt };
    dropTarget.dispatchEvent(new DragEvent("dragenter", opts));
    dropTarget.dispatchEvent(new DragEvent("dragover", opts));
    dropTarget.dispatchEvent(new DragEvent("drop", opts));
    return waitUntil(function() {
      return composerAttachmentCount() > before;
    }, 1800);
  };
  if (await tryDrop(document)) return "drop";
  try {
    editor.focus();
    const dt = makeFileDataTransfer(fresh);
    editor.dispatchEvent(new ClipboardEvent("paste", { bubbles: true, cancelable: true, clipboardData: dt }));
    if (await waitUntil(function() {
      return composerAttachmentCount() > before;
    }, 1800)) return "paste";
  } catch (e) {
  }
  const card = editor.closest("[data-composer-card]") || editor;
  if (await tryDrop(editor) || await tryDrop(card)) return "drop";
  throw new Error("\u56FE\u7247\u672A\u80FD\u52A0\u5165\u5BF9\u8BDD\u8F93\u5165\u6846\uFF0C\u8BF7\u624B\u52A8\u628A\u56FE\u7247\u62D6\u5165\u8F93\u5165\u6846");
}
function sameFileInputUsable(input) {
  try {
    return input && input.tagName === "INPUT" && input.type === "file";
  } catch (e) {
    return false;
  }
}
async function fetchPathAsFile(spec) {
  const res = await fetch(spec.path, { credentials: "same-origin", cache: "no-store" });
  if (!res.ok) throw new Error("\u8BFB\u53D6\u53C2\u8003\u56FE\u5931\u8D25 HTTP " + res.status);
  const blob = await res.blob();
  const ext = (blob.type.split("/")[1] || "png").replace("jpeg", "jpg") || "png";
  const baseName = String(spec.name || "workbench-ref").replace(/[\\/:*?"<>|]+/g, "_").slice(0, 48) || "workbench-ref";
  const fileName = /\.(png|jpe?g|webp|gif)$/i.test(baseName) ? baseName : baseName + "-" + Date.now().toString(36) + "." + ext;
  return new File([blob], fileName, { type: blob.type || "image/png" });
}
function globalToast(message, kind) {
  try {
    let el = document.getElementById("iwb-global-toast");
    if (!el) {
      el = document.createElement("div");
      el.id = "iwb-global-toast";
      document.body.appendChild(el);
    }
    el.className = "iwb-global-toast" + (kind ? " " + kind : "");
    el.textContent = String(message || "");
    el.style.display = "block";
    clearTimeout(el._iwbTimer);
    el._iwbTimer = setTimeout(function() {
      if (el && el.parentNode) el.style.display = "none";
    }, 3200);
  } catch (e) {
  }
}
async function performPendingFill(pending) {
  try {
    const formal = await performFormalFill(pending);
    if (formal) return formal;
  } catch (e) {
  }
  await waitUntil(function() {
    return !!findComposerInput();
  }, 4e3);
  if (!findComposerInput()) throw new Error("\u6CA1\u6709\u627E\u5230\u5BF9\u8BDD\u8F93\u5165\u6846\uFF1A\u8BF7\u5148\u6253\u5F00\u6216\u65B0\u5EFA\u4E00\u4E2A\u4F1A\u8BDD");
  const files = [];
  for (let i = 0; i < (pending.fileSpecs || []).length; i++) {
    try {
      files.push(await fetchPathAsFile(pending.fileSpecs[i]));
    } catch (e) {
    }
  }
  if (files.length) await attachFilesToComposer(files);
  if (pending.text) await setComposerText(pending.text, false);
  return { files: files.length, formal: false };
}
function requestFillChat(pending, openConversation) {
  if (!pending || !pending.text && !(pending.fileSpecs && pending.fileSpecs.length)) return;
  composerState.pending = { text: pending.text || "", fileSpecs: pending.fileSpecs || [], at: Date.now() };
  if (typeof openConversation === "function") openConversation();
}
function syncWorkbenchContext(payload, explicitSessionId) {
  try {
    const sessionId = explicitSessionId !== void 0 ? String(explicitSessionId || "") : resolveActiveSessionId();
    const prev = sessionId ? sessionContextStore.get(sessionId) || {} : {};
    const merged = sessionId ? Object.assign({}, prev, payload) : payload;
    if (sessionId) sessionContextStore.set(sessionId, merged);
    const body = Object.assign({ sessionId }, merged);
    if (!Object.prototype.hasOwnProperty.call(body, "baseDraftRevision")) {
      body.baseDraftRevision = Number(prev.draftRevision) || 0;
    }
    apiPost("/context", body).catch(function() {
    });
  } catch (e) {
  }
}
function openRightbarWorkbenchFromMain(onError) {
  const layout = clientService("layout");
  if (layout && typeof layout.selectPanel === "function") {
    try {
      layout.selectPanel(null);
    } catch (e) {
      if (typeof onError === "function") onError(e);
      return;
    }
  }
  let attempts = 0;
  function attempt() {
    attempts++;
    const service = clientService("sidebarRight");
    try {
      if (service && typeof service.openTab === "function") {
        service.openTab(IMAGE_WORKBENCH_TAB_KIND);
        return;
      }
    } catch (e) {
      if (attempts >= 12) {
        if (typeof onError === "function") onError(e);
        return;
      }
      setTimeout(attempt, 90);
      return;
    }
    if (attempts >= 12) {
      if (typeof onError === "function") onError(new Error("\u53F3\u4FA7\u680F\u670D\u52A1\u4E0D\u53EF\u7528"));
      return;
    }
    setTimeout(attempt, 90);
  }
  setTimeout(attempt, 50);
}
function openMainWorkbenchFromRightbar(onError) {
  const layout = clientService("layout");
  try {
    if (!layout || typeof layout.selectPanel !== "function") throw new Error("layout \u670D\u52A1\u4E0D\u53EF\u7528");
    layout.selectPanel("image-workbench");
  } catch (e) {
    if (typeof onError === "function") onError(e);
  }
}
function registerWorkbenchResource(ctx) {
  const resources = clientService("resources") || (typeof ctx.get === "function" ? ctx.get("resources", false) : null) || ctx.resources;
  if (!resources || typeof resources.register !== "function") return;
  try {
    ctx.effect(function() {
      const dispose = resources.register({
        protocol: "image-workbench",
        async *open(address, openCtx) {
          const signal = openCtx && openCtx.signal;
          try {
            const u = new URL(address);
            const parts = u.pathname.split("/").filter(Boolean);
            if (parts[0] !== "history" || !parts[1]) throw new Error("\u4E0D\u652F\u6301\u7684\u56FE\u7247\u8D44\u6E90\u5730\u5740");
            const id = decodeURIComponent(parts[1]);
            const index = Math.max(0, Number(parts[2] || 0) | 0);
            const res = await fetch(API + "/file?h=" + encodeURIComponent(id) + "&i=" + index, {
              credentials: "same-origin",
              signal
            });
            if (!res.ok) throw new Error("\u56FE\u7247\u8BFB\u53D6\u5931\u8D25 HTTP " + res.status);
            const blob = await res.blob();
            const url = URL.createObjectURL(blob);
            const revoke = function() {
              try {
                URL.revokeObjectURL(url);
              } catch (e) {
              }
            };
            if (signal) {
              if (signal.aborted) {
                revoke();
                return;
              }
              signal.addEventListener("abort", revoke, { once: true });
            }
            yield { ok: true, value: { historyId: id, index, url, mediaType: blob.type || "image/png" } };
          } catch (e) {
            if (signal && signal.aborted) return;
            yield { ok: false, error: { code: "IMAGE_READ_FAILED", message: String(e && e.message || e) } };
          }
        }
      });
      return function() {
        try {
          if (typeof dispose === "function") dispose();
        } catch (e) {
        }
      };
    }, "image-workbench: resource protocol");
  } catch (e) {
    try {
      console.warn("[dsh-image-workbench] \u56FE\u7247\u8D44\u6E90\u534F\u8BAE\u6CE8\u518C\u5931\u8D25\uFF1A", e);
    } catch (x) {
    }
  }
}

// src/client/shared/SidebarIcon.js
function SidebarIcon(props) {
  const size = props && props.size || 16;
  return h("svg", {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.7,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    "aria-hidden": true
  }, h("g", { dangerouslySetInnerHTML: { __html: ICONS.image + ICONS.sparkles } }));
}

// src/client/styles.css
var styles_default = `\r
    /* ---- Design tokens (single source of truth for every plugin root) ---- */\r
    .iwb-root, .iwb-toolcard, .iwb-global-toast, .iwb-settings-page {\r
      --iwb-bg: #09090b;\r
      --iwb-panel: #121214;\r
      --iwb-panel-2: #18181b;\r
      --iwb-surface: #121214;\r
      --iwb-surface-2: #18181b;\r
      --iwb-glass: rgba(18,18,21,.84);\r
      --iwb-line: rgba(255,255,255,.075);\r
      --iwb-line-2: rgba(255,255,255,.15);\r
      --iwb-text: #f4f4f5;\r
      --iwb-muted: #a1a1aa;\r
      --iwb-faint: #6b6b76;\r
      --iwb-accent: #8b7cff;\r
      --iwb-accent-soft: rgba(139,124,255,.14);\r
      --iwb-accent-2: #5eead4;\r
      --iwb-primary: #f4f4f5;\r
      --iwb-primary-hover: #ffffff;\r
      --iwb-cta-bg: #f4f4f5;\r
      --iwb-cta-fg: #09090b;\r
      --iwb-ok: #4ade80;\r
      --iwb-ok-soft: rgba(74,222,128,.12);\r
      --iwb-bad: #fb7185;\r
      --iwb-bad-soft: rgba(251,113,133,.12);\r
      --iwb-warn: #fbbf24;\r
      --iwb-warn-soft: rgba(251,191,36,.12);\r
      --iwb-dot: rgba(255,255,255,.08);\r
      --iwb-media-bg: #0b0b0d;\r
      --iwb-media-bg-2: #131316;\r
      --iwb-overlay: rgba(0,0,0,.7);\r
      --iwb-card-overlay: linear-gradient(180deg, rgba(9,9,11,0) 28%, rgba(9,9,11,.9) 100%);\r
      --iwb-shadow: 0 18px 48px rgba(0,0,0,.42), 0 2px 8px rgba(0,0,0,.22);\r
      --iwb-shadow-sm: 0 6px 18px rgba(0,0,0,.16);\r
      --iwb-shadow-hover: 0 12px 30px rgba(0,0,0,.28);\r
      --iwb-shadow-modal: 0 32px 80px rgba(0,0,0,.55);\r
      --iwb-focus-ring: rgba(139,124,255,.45);\r
      --iwb-radius-xs: 6px;\r
      --iwb-radius-sm: 8px;\r
      --iwb-radius-md: 10px;\r
      --iwb-radius-lg: 12px;\r
      --iwb-radius-xl: 16px;\r
      --iwb-radius-2xl: 20px;\r
      --iwb-radius-pill: 999px;\r
      --iwb-space-1: 4px;\r
      --iwb-space-2: 8px;\r
      --iwb-space-3: 12px;\r
      --iwb-space-4: 16px;\r
      --iwb-space-5: 20px;\r
      --iwb-space-6: 24px;\r
      --iwb-text-2xs: 10px;\r
      --iwb-text-xs: 11px;\r
      --iwb-text-sm: 12px;\r
      --iwb-text-md: 13px;\r
      --iwb-text-lg: 14px;\r
      --iwb-text-xl: 16px;\r
      --iwb-text-2xl: 22px;\r
      --iwb-text-display: 34px;\r
      --iwb-ease: cubic-bezier(.2,.8,.2,1);\r
      --iwb-duration-fast: .15s;\r
      --iwb-duration-base: .18s;\r
      --iwb-z-modal: 2000;\r
      --iwb-z-lightbox: 3000;\r
      --iwb-z-toast: 99999;\r
      font-family: "Geist", "Inter", "SF Pro Display", "Segoe UI", "PingFang SC", "Microsoft YaHei", system-ui, sans-serif;\r
      font-feature-settings: "cv02", "cv03", "cv04", "cv11";\r
      -webkit-font-smoothing: antialiased;\r
    }\r
    .iwb-root {\r
      height: 100%; width: 100%; min-height: 520px; box-sizing: border-box;\r
      display: flex; flex-direction: column; overflow: hidden;\r
      background: var(--iwb-bg);\r
      color: var(--iwb-text);\r
      font-size: 13px; color-scheme: dark;\r
      container-type: inline-size;\r
    }\r
    .iwb-root, .iwb-toolcard, .iwb-global-toast, .iwb-settings-page { box-sizing: border-box; }\r
    .iwb-root *, .iwb-root *::before, .iwb-root *::after,\r
    .iwb-toolcard *, .iwb-settings-page *,\r
    .iwb-global-toast * { box-sizing: border-box; }\r
    .iwb-root button, .iwb-root input, .iwb-root textarea, .iwb-root select,\r
    .iwb-toolcard button, .iwb-settings-page button, .iwb-settings-page input,\r
    .iwb-settings-page textarea, .iwb-settings-page select { font: inherit; }\r
    .iwb-root button, .iwb-toolcard button, .iwb-settings-page button { -webkit-tap-highlight-color: transparent; }\r
    .iwb-root ::-webkit-scrollbar { width: 7px; height: 7px; }\r
    .iwb-root ::-webkit-scrollbar-thumb { background: rgba(255,255,255,.14); border-radius: 8px; }\r
    .iwb-root ::-webkit-scrollbar-thumb:hover { background: rgba(255,255,255,.24); }\r
    .iwb-root ::-webkit-scrollbar-track { background: transparent; }\r
\r
    /* Topbar layout base (visual styling lives in the Studio section) */\r
    .iwb-topbar { display: flex; align-items: center; justify-content: space-between; flex-shrink: 0; }\r
    .iwb-brand { display: flex; align-items: center; min-width: 0; }\r
    .iwb-brand > .iwb-tx { min-width: 0; }\r
    .iwb-logo { display: flex; align-items: center; justify-content: center; flex-shrink: 0; }\r
    .iwb-title { white-space: nowrap; }\r
    .iwb-subtitle { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }\r
    .iwb-top-actions { display: flex; align-items: center; flex-shrink: 0; }\r
    .iwb-top-tools, .iwb-top-status { display: flex; align-items: center; gap: 6px; min-width: 0; }\r
    .iwb-top-status { flex-shrink: 0; }\r
    .iwb-top-label { max-width: 120px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\r
    .iwb-workspace-switch { display: flex; flex-shrink: 0; }\r
    .iwb-ws-btn { display: inline-flex; align-items: center; gap: 6px; white-space: nowrap; cursor: pointer; }\r
    .iwb-status-pill { display: inline-flex; align-items: center; gap: 7px; white-space: nowrap; cursor: pointer; transition: background var(--iwb-duration-base), border-color var(--iwb-duration-base), color var(--iwb-duration-base); }\r
    .iwb-status-provider { overflow: hidden; text-overflow: ellipsis; }\r
    .iwb-status-gear { display: inline-flex; align-items: center; margin-left: 2px; }\r
    .iwb-top-divider { width: 1px; flex-shrink: 0; }\r
    .iwb-task-label { max-width: 150px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\r
    .iwb-task-count { display: inline-flex; align-items: center; justify-content: center; min-width: 17px; height: 17px; padding: 0 5px; border-radius: var(--iwb-radius-pill); font-size: var(--iwb-text-2xs); line-height: 1; }\r
    .iwb-status-dot { width: 7px; height: 7px; border-radius: 50%; background: var(--iwb-ok); flex-shrink: 0; }\r
    .iwb-status-dot.bad { background: var(--iwb-warn); }\r
    .iwb-key-ok, .iwb-key-bad { font-size: var(--iwb-text-xs); }\r
\r
    /* Shared control layout base (visual styling lives in the Studio section) */\r
    .iwb-btn { display: inline-flex; align-items: center; justify-content: center; gap: 6px; white-space: nowrap; cursor: pointer; }\r
    .iwb-btn:disabled { cursor: not-allowed; }\r
    .iwb-icon-btn { width: 32px; height: 32px; display: inline-flex; align-items: center; justify-content: center; cursor: pointer; transition: color .18s, border-color .18s, background .18s, box-shadow .18s; }\r
    .iwb-icon-btn:disabled { opacity: .42; cursor: not-allowed; }\r
    .iwb-icon-btn.tiny { padding: 0; font-size: var(--iwb-text-2xs); flex-shrink: 0; }\r
    .iwb-icon-btn.tiny.danger { color: var(--iwb-bad); width: auto; padding: 0 5px; }\r
    .iwb-spinning { animation: iwb-spin .8s linear infinite; }\r
    .iwb-side-head-actions { display: flex; align-items: center; gap: 6px; flex-shrink: 0; }\r
\r
    /* Asset library layout base (visual styling lives in the Studio section) */\r
    .iwb-library-layout { position: relative; display: grid; grid-template-columns: minmax(190px, 230px) minmax(0, 1fr) minmax(290px, 350px); gap: 12px; padding: 12px 16px 8px; flex: 1; min-height: 0; overflow: hidden; }\r
    .iwb-lib-side-actions { display: flex; flex-shrink: 0; }\r
    .iwb-lib-side-actions .iwb-btn { flex: 1; justify-content: center; }\r
    .iwb-lib-nav { flex: 1; min-height: 0; overflow-y: auto; display: flex; flex-direction: column; }\r
    .iwb-lib-nav-section { display: flex; flex-direction: column; gap: 3px; }\r
    .iwb-lib-nav-item { position: relative; display: flex; align-items: center; justify-content: space-between; gap: 8px; border: 1px solid transparent; background: transparent; cursor: pointer; font-size: var(--iwb-text-sm); text-align: left; transition: color .16s, background .16s, border-color .16s; }\r
    .iwb-lib-count { border-radius: var(--iwb-radius-pill); font-size: var(--iwb-text-2xs); text-align: center; }\r
    .iwb-lib-tag-list { display: flex; flex-wrap: wrap; gap: 5px; padding: 0 4px; }\r
    .iwb-lib-main { min-width: 0; }\r
    .iwb-lib-toolbar { display: flex; align-items: center; flex-shrink: 0; }\r
    .iwb-lib-toolbar .iwb-lib-sort { flex: 0 0 98px; width: 98px; min-width: 0; }\r
    .iwb-lib-batchbar { display: flex; align-items: center; gap: 7px; flex-shrink: 0; flex-wrap: wrap; }\r
    .iwb-lib-batch-count { padding: 2px 8px; border-radius: var(--iwb-radius-pill); font-size: var(--iwb-text-sm); font-weight: 600; }\r
    .iwb-lib-batchbar .iwb-input { width: 104px; }\r
    .iwb-library-grid { display: grid; align-content: start; }\r
    .iwb-lib-card { position: relative; cursor: pointer; overflow: hidden; }\r
    .iwb-lib-cover { display: flex; align-items: center; justify-content: center; overflow: hidden; }\r
    .iwb-lib-check { appearance: none; -webkit-appearance: none; margin: 0; border-radius: 5px; cursor: pointer; backdrop-filter: blur(4px); transition: background .15s, border-color .15s, box-shadow .15s; }\r
    .iwb-lib-check:checked { background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='white' stroke-width='3.5' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M5 12l4.5 4.5L19 7'/%3E%3C/svg%3E"); background-repeat: no-repeat; background-position: center; background-size: 12px; }\r
    .iwb-lib-fav { display: flex; align-items: center; justify-content: center; border-radius: var(--iwb-radius-pill); cursor: pointer; padding: 0; backdrop-filter: blur(5px); transition: color .15s, background .15s, transform .15s, border-color .15s; }\r
    .iwb-lib-fav.on svg, .iwb-lib-fav-on svg { fill: currentColor; }\r
    .iwb-lib-card-name { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }\r
    .iwb-lib-card-tag { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }\r
    .iwb-lib-more { padding: 9px 12px 13px; display: flex; justify-content: center; flex-shrink: 0; }\r
    .iwb-lib-detail { min-width: 0; }\r
    .iwb-lib-detail-body { flex: 1; min-height: 0; overflow-y: auto; display: flex; flex-direction: column; }\r
    .iwb-lib-detail-img { width: 100%; min-height: 130px; max-height: 280px; border: 1px solid var(--iwb-line); overflow: hidden; padding: 0; cursor: zoom-in; display: flex; align-items: center; justify-content: center; transition: border-color .18s, box-shadow .18s; }\r
    .iwb-lib-detail-img .iwb-img { width: 100%; height: 100%; max-height: 278px; object-fit: contain; display: block; }\r
    .iwb-lib-gallery { display: flex; gap: 7px; overflow-x: auto; padding-bottom: 2px; }\r
    .iwb-lib-thumb { flex: 0 0 auto; border: 1px solid var(--iwb-line); padding: 0; overflow: hidden; cursor: pointer; transition: border-color .15s, transform .15s, box-shadow .15s; }\r
    .iwb-lib-thumb .iwb-img { width: 100%; height: 100%; object-fit: contain; display: block; }\r
    .iwb-lib-meta { display: flex; flex-direction: column; gap: 9px; }\r
    .iwb-lib-meta-row { display: flex; flex-wrap: wrap; gap: 8px 12px; font-size: var(--iwb-text-xs); color: var(--iwb-muted); }\r
    .iwb-lib-detail-tags { display: flex; flex-wrap: wrap; gap: 5px; }\r
    .iwb-lib-desc { font-size: var(--iwb-text-sm); line-height: 1.65; color: var(--iwb-muted); white-space: pre-wrap; word-break: break-word; border: 1px solid var(--iwb-line); border-radius: var(--iwb-radius-md); padding: 9px 10px; }\r
    .iwb-lib-pieces { display: flex; flex-direction: column; gap: 6px; }\r
    .iwb-lib-piece { display: flex; align-items: center; gap: 6px; font-size: var(--iwb-text-xs); color: var(--iwb-muted); padding: 6px 8px; border: 1px solid var(--iwb-line); border-radius: var(--iwb-radius-sm); }\r
    .iwb-lib-piece-edit { display: flex; flex-direction: column; gap: 6px; }\r
    .iwb-lib-piece-edit-row { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) auto; gap: 6px; align-items: center; }\r
    .iwb-lib-dropzone { border: 1.5px dashed var(--iwb-line-2); border-radius: var(--iwb-radius-lg); padding: 20px 14px; display: flex; flex-direction: column; align-items: center; gap: 7px; text-align: center; cursor: pointer; color: var(--iwb-muted); transition: border-color .18s, background .18s, color .18s; }\r
    .iwb-lib-add-files { display: flex; flex-direction: column; gap: 5px; max-height: 180px; overflow-y: auto; }\r
    .iwb-lib-add-file { display: flex; align-items: center; gap: 8px; padding: 6px 8px; border: 1px solid var(--iwb-line); border-radius: var(--iwb-radius-sm); background: rgba(255,255,255,.025); }\r
    .iwb-lib-add-file .iwb-asset-name { flex: 1; }\r
    .iwb-lib-add-file .iwb-asset-tag { margin-top: 0; white-space: nowrap; flex-shrink: 0; }\r
    .iwb-lib-dropmask { position: absolute; inset: 0; z-index: 20; border-radius: var(--iwb-radius-xl); border: 2px dashed var(--iwb-accent); background: rgba(13,17,26,.86); color: var(--iwb-text); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; font-size: var(--iwb-text-lg); font-weight: 600; pointer-events: none; backdrop-filter: blur(5px); }\r
    .iwb-lib-detail-foot { gap: 7px; }\r
    .iwb-lib-foot-row { display: flex; align-items: center; gap: 6px; row-gap: 6px; flex-wrap: wrap; min-width: 0; }\r
    .iwb-lib-foot-row > .iwb-btn.primary { flex: 1 1 120px; }\r
    .iwb-lib-foot-row > .iwb-btn:not(.primary):not(.small) { flex: 1 1 70px; }\r
    .iwb-lib-foot-row > select { flex: 1 1 auto; min-width: 0; }\r
    .iwb-lib-foot-row > .iwb-btn.small { flex: 0 0 auto; }\r
    .iwb-modal.iwb-extract-modal { width: min(1320px, 96vw); height: min(880px, 92vh); max-height: 92vh; display: flex; flex-direction: column; padding: 0; overflow: hidden; }\r
    .iwb-extract-body { flex: 1; min-height: 0; display: flex; overflow: hidden; }\r
    .iwb-extract-body > .iwb-asset-layout { flex: 1; min-height: 0; padding: 10px 12px; }\r
    .iwb-row { display: flex; align-items: center; gap: 8px; }\r
    .iwb-link { cursor: pointer; text-underline-offset: 2px; }\r
\r
    .iwb-modebar { display: flex; align-items: center; justify-content: space-between; flex-shrink: 0; flex-wrap: wrap; }\r
    .iwb-mode-tabs { display: flex; align-items: center; flex-wrap: nowrap; max-width: 100%; scrollbar-width: thin; }\r
    .iwb-mode-tab { display: inline-flex; align-items: center; gap: 6px; cursor: pointer; transition: color .16s, background .16s, border-color .16s; }\r
\r
    .iwb-workspace { display: grid; grid-template-columns: minmax(210px, 260px) minmax(0, 1fr) minmax(300px, 350px); gap: 12px; padding: 12px 16px 8px; flex: 1; min-height: 0; overflow: hidden; }\r
    .iwb-workspace-no-shelf { grid-template-columns: minmax(0, 1fr) minmax(300px, 350px); }\r
    .iwb-asset-layout { display: grid; grid-template-columns: minmax(210px, 260px) minmax(0, 1fr) minmax(300px, 350px); gap: 12px; padding: 12px 16px; flex: 1; min-height: 0; overflow: hidden; }\r
    .iwb-role-layout { display: grid; grid-template-columns: minmax(210px, 260px) minmax(0, 1fr) minmax(300px, 350px); gap: 12px; padding: 12px 16px; flex: 1; min-height: 0; overflow: hidden; }\r
    .iwb-role-layout.iwb-role-simple { grid-template-columns: minmax(220px, 280px) minmax(0, 1fr); }\r
    .iwb-role-main { min-height: 0; background: linear-gradient(180deg, rgba(24,30,43,.94), var(--iwb-panel)); border: 1px solid rgba(255,255,255,.09); border-radius: 14px; overflow: hidden; display: flex; flex-direction: column; box-shadow: 0 12px 32px rgba(0,0,0,.16), inset 0 1px 0 rgba(255,255,255,.025); }\r
    .iwb-role-panel { flex: 1; min-height: 0; display: flex; flex-direction: column; }\r
    .iwb-role-panel-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-shrink: 0; }\r
    .iwb-role-panel-sub { color: var(--iwb-muted); font-size: 11px; margin-top: 3px; }\r
    .iwb-role-panel-body { flex: 1; min-height: 0; overflow-y: auto; display: flex; flex-direction: column; }\r
    .iwb-role-identity { display: flex; align-items: flex-start; gap: 14px; }\r
    .iwb-role-identity .iwb-role-avatar { width: 76px; height: 92px; }\r
    .iwb-role-name-input { font-size: 16px; font-weight: 700; }\r
    .iwb-role-side-foot { flex-shrink: 0; padding: 8px 12px; border-top: 1px solid var(--iwb-line); display: flex; align-items: center; justify-content: space-between; gap: 8px; }\r
    .iwb-role-side-foot .iwb-link { border: 0; background: transparent; padding: 0; font-size: 11px; }\r
    .iwb-role-danger { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; padding-top: 8px; border-top: 1px solid var(--iwb-line); }\r
    .iwb-role-card { cursor: pointer; }\r
    .iwb-role-card.active { border-color: var(--iwb-accent); background: var(--iwb-accent-soft); box-shadow: 0 0 0 1px var(--iwb-accent-soft); }\r
    .iwb-role-star { width: 26px; height: 26px; border: 0; border-radius: var(--iwb-radius-sm); background: transparent; color: var(--iwb-faint); cursor: pointer; font-size: 15px; line-height: 1; flex-shrink: 0; transition: background .15s, color .15s, transform .15s; }\r
    .iwb-role-star:hover { background: rgba(255,255,255,.08); color: var(--iwb-warn); transform: scale(1.06); }\r
    .iwb-role-star.on { color: var(--iwb-warn); }\r
    .iwb-role-gen-actions { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 7px; }\r
    .iwb-role-gen-actions .iwb-btn { width: 100%; }\r
    .iwb-role-initial { width: 100%; height: 100%; display: flex; align-items: center; justify-content: center; font-size: var(--iwb-text-xl); font-weight: 700; color: var(--iwb-accent); background: var(--iwb-accent-soft); }\r
    .iwb-role-initial.big { font-size: 32px; }\r
    .iwb-role-avatar { width: 96px; height: 112px; border-radius: 12px; overflow: hidden; flex-shrink: 0; background: #0a0c11; border: 1px solid var(--iwb-line); display: flex; align-items: center; justify-content: center; }\r
    .iwb-role-avatar .iwb-img { width: 100%; height: 100%; object-fit: cover; cursor: zoom-in; display: block; }\r
    .iwb-role-stats { color: var(--iwb-faint); font-size: 11px; margin-top: 5px; }\r
    .iwb-pill { font-size: var(--iwb-text-2xs); padding: 2px 7px; border-radius: var(--iwb-radius-pill); border: 1px solid var(--iwb-line); color: var(--iwb-muted); background: var(--iwb-surface-2); white-space: nowrap; }\r
    .iwb-role-section { display: flex; flex-direction: column; gap: 8px; }\r
    .iwb-role-section .iwb-section-head { padding: 0; }\r
    .iwb-role-advanced { padding: 8px 10px; }\r
    .iwb-role-advanced-summary { cursor: pointer; font-size: 11px; color: var(--iwb-muted); font-weight: 600; user-select: none; }\r
    .iwb-role-advanced-body { display: flex; flex-direction: column; gap: 9px; margin-top: 9px; }\r
    .iwb-ref-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 9px; }\r
    .iwb-draft-ref-grid { grid-template-columns: repeat(auto-fill, minmax(140px, 170px)); gap: 8px; }\r
    .iwb-draft-ref-grid .iwb-role-ref-img { height: 96px; }\r
    .iwb-draft-ref-grid .iwb-role-ref-meta { padding: 6px; }\r
    .iwb-role-ref { border: 1px solid var(--iwb-line); border-radius: 10px; overflow: hidden; background: rgba(255,255,255,.025); }\r
    .iwb-role-ref.primary { border-color: rgba(82,211,162,.5); }\r
    .iwb-role-ref-img { height: 120px; background: #090b10; overflow: hidden; }\r
    .iwb-role-ref-img .iwb-img { width: 100%; height: 100%; object-fit: cover; cursor: zoom-in; display: block; }\r
    .iwb-role-ref-meta { padding: 7px 8px; display: flex; flex-direction: column; gap: 3px; }\r
    .iwb-role-ref-type-select { width: auto; min-width: 68px; height: 24px; padding: 0 6px; font-size: var(--iwb-text-2xs); border-radius: var(--iwb-radius-xs); }\r
    .iwb-role-ref-actions { min-height: 20px; }\r
    @media (hover: hover) and (pointer: fine) {\r
      .iwb-role-ref-actions .iwb-btn { opacity: 0; pointer-events: none; transition: opacity .15s; }\r
      .iwb-role-ref:hover .iwb-role-ref-actions .iwb-btn, .iwb-role-ref:focus-within .iwb-role-ref-actions .iwb-btn { opacity: 1; pointer-events: auto; }\r
    }\r
    .iwb-version-list { display: flex; flex-direction: column; gap: 5px; }\r
    .iwb-version-row { display: flex; align-items: center; gap: 8px; border: 1px solid var(--iwb-line); border-radius: 8px; padding: 6px 8px; background: rgba(255,255,255,.022); }\r
    .iwb-version-meta { flex: 1; min-width: 0; display: flex; align-items: center; gap: 7px; flex-wrap: wrap; }\r
    .iwb-version-tag { font-family: ui-monospace, Consolas, monospace; font-size: var(--iwb-text-2xs); padding: 1px 5px; border-radius: var(--iwb-radius-xs); }\r
    .iwb-version-note { font-size: var(--iwb-text-xs); color: var(--iwb-text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 240px; }\r
    .iwb-version-time { font-size: var(--iwb-text-2xs); color: var(--iwb-faint); }\r
    .iwb-consistency-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(130px, 1fr)); gap: 8px; }\r
    .iwb-consistency-card { border: 1px solid var(--iwb-line); border-radius: var(--iwb-radius-sm); overflow: hidden; background: var(--iwb-media-bg); min-height: 78px; }\r
    .iwb-baseline-suggest { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; padding: 8px 10px; border: 1px solid transparent; border-radius: var(--iwb-radius-md); background: var(--iwb-accent-soft); color: var(--iwb-text); font-size: var(--iwb-text-xs); }\r
    .iwb-role-restore-btn { height: 24px; padding: 0 8px; font-size: var(--iwb-text-2xs); }\r
    .iwb-consistency-card .iwb-img { width: 100%; height: 96px; object-fit: cover; display: block; cursor: zoom-in; }\r
    .iwb-consistency-card.fail { display: flex; align-items: center; justify-content: center; }\r
    .iwb-consistency-score { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }\r
    .iwb-consistency-score .iwb-input.small { width: auto; flex: 1 1 100px; min-width: 90px; }\r
    .iwb-source-card { border: 1px solid var(--iwb-line); border-radius: var(--iwb-radius-md); overflow: hidden; background: var(--iwb-surface-2); padding: 6px; display: flex; flex-direction: column; gap: 6px; }\r
    .iwb-source-card img { display: block; width: 100%; max-height: 120px; object-fit: contain; background: var(--iwb-media-bg); border-radius: var(--iwb-radius-xs); }\r
    .iwb-asset-stage { flex: 1; min-height: 0; overflow: auto; display: flex; align-items: center; justify-content: center; padding: 14px; background: radial-gradient(circle at 50% 35%, var(--iwb-accent-soft), transparent 62%); }\r
    .iwb-asset-stage-canvas { position: relative; display: inline-block; max-width: 100%; line-height: 0; cursor: crosshair; user-select: none; touch-action: none; border-radius: var(--iwb-radius-sm); overflow: hidden; box-shadow: var(--iwb-shadow-sm); }\r
    .iwb-asset-stage-canvas img { display: block; max-width: 100%; max-height: 460px; pointer-events: none; user-select: none; }\r
    .iwb-box { position: absolute; border: 1.5px solid var(--iwb-accent); background: var(--iwb-accent-soft); border-radius: 3px; cursor: pointer; pointer-events: auto; min-width: 4px; min-height: 4px; }\r
    .iwb-box.active { border-color: var(--iwb-accent-2); background: rgba(94,234,212,.18); box-shadow: 0 0 0 1px rgba(94,234,212,.35); }\r
    .iwb-box.dragging { border-style: dashed; border-color: var(--iwb-warn); background: var(--iwb-warn-soft); pointer-events: none; }\r
    .iwb-box-label { position: absolute; left: -1px; top: -1px; transform: translateY(-100%); background: var(--iwb-accent); color: #fff; font-size: var(--iwb-text-2xs); line-height: 1.4; padding: 1px 5px; border-radius: 4px 4px 4px 0; white-space: nowrap; max-width: 140px; overflow: hidden; text-overflow: ellipsis; pointer-events: none; }\r
    .iwb-box.active .iwb-box-label { background: var(--iwb-accent-2); color: var(--iwb-bg); }\r
    .iwb-box-x { position: absolute; right: -7px; top: -7px; width: 18px; height: 18px; border-radius: 50%; border: 1px solid var(--iwb-line-2); background: var(--iwb-surface); color: var(--iwb-text); display: flex; align-items: center; justify-content: center; cursor: pointer; padding: 0; line-height: 1; }\r
    .iwb-box-x:hover { background: var(--iwb-bad); color: #fff; }\r
    .iwb-asset-empty { max-width: 380px; }\r
    .iwb-type-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }\r
    .iwb-type-btn { height: 30px; border-radius: var(--iwb-radius-sm); border: 1px solid var(--iwb-line); background: var(--iwb-surface-2); color: var(--iwb-muted); cursor: pointer; font-size: var(--iwb-text-xs); }\r
    .iwb-type-btn:hover { color: var(--iwb-text); border-color: var(--iwb-line-2); }\r
    .iwb-type-btn.active { color: var(--iwb-accent); border-color: var(--iwb-accent); background: var(--iwb-accent-soft); }\r
    .iwb-asset-more { border: 1px solid var(--iwb-line); border-radius: var(--iwb-radius-sm); padding: 9px 10px; background: var(--iwb-surface-2); }\r
    .iwb-asset-more summary { cursor: pointer; font-size: var(--iwb-text-xs); color: var(--iwb-muted); font-weight: 600; user-select: none; }\r
    .iwb-asset-more-body { display: flex; flex-direction: column; gap: 9px; margin-top: 9px; }\r
    .iwb-role-asset { display: flex; align-items: center; justify-content: space-between; gap: 8px; border: 1px solid var(--iwb-line); border-radius: var(--iwb-radius-sm); padding: 8px 9px; background: var(--iwb-surface-2); }\r
    .iwb-role-asset-tx { min-width: 0; }\r
    .iwb-role-asset-title { font-size: var(--iwb-text-sm); font-weight: 600; color: var(--iwb-muted); }\r
    .iwb-side, .iwb-canvas, .iwb-right { min-height: 0; overflow: hidden; display: flex; flex-direction: column; }\r
    .iwb-side-head { display: flex; align-items: center; justify-content: space-between; flex-shrink: 0; }\r
    .iwb-side-tabs { display: flex; flex-shrink: 0; }\r
    .iwb-side-tab { flex: 1; min-width: 0; padding: 0 4px; border: 0; background: transparent; cursor: pointer; white-space: nowrap; transition: color .16s, background .16s, box-shadow .16s; }\r
    .iwb-gal-license { font-size: var(--iwb-text-2xs); color: var(--iwb-faint); line-height: 1.55; padding: 7px 6px 2px; border-top: 1px solid var(--iwb-line); margin-top: 4px; }\r
    .iwb-search-box { position: relative; display: flex; align-items: center; width: 100%; min-width: 0; }\r
    .iwb-search-box > svg { position: absolute; pointer-events: none; }\r
    .iwb-search-box .iwb-search-input { width: 100%; padding-left: 30px; padding-right: 30px; }\r
    .iwb-search-box .iwb-search-clear { position: absolute; padding: 0; border: 0; border-radius: 50%; display: flex; align-items: center; justify-content: center; cursor: pointer; transition: background .15s, color .15s; }\r
    .iwb-chip-row { display: flex; flex-wrap: wrap; flex-shrink: 0; }\r
    .iwb-chip { display: inline-flex; align-items: center; justify-content: center; gap: 4px; cursor: pointer; transition: color .16s, background .16s, border-color .16s, box-shadow .16s; }\r
    .iwb-chip svg { opacity: .85; }\r
    .iwb-asset-card { color: inherit; cursor: pointer; }\r
    .iwb-asset-thumb { display: flex; align-items: center; justify-content: center; }\r
    .iwb-asset-thumb .iwb-img { width: 100%; height: 100%; object-fit: cover; }\r
    .iwb-asset-name { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }\r
    .iwb-asset-tag { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }\r
\r
    .iwb-canvas-inner { flex: 1; min-height: 0; overflow-y: auto; padding: 12px; }\r
    .iwb-section-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 11px 12px 8px; flex-shrink: 0; }\r
    .iwb-canvas-inner > .iwb-section-head { padding: 0 0 10px; }\r
    .iwb-canvas-inner .iwb-section-sub { display: inline-block; margin-left: 7px; }\r
    .iwb-target-hint { color: var(--iwb-muted); font-size: 11px; }\r
    .iwb-slot-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(155px, 1fr)); gap: 9px; }\r
    .iwb-slot { padding: 10px; border-radius: 12px; border: 1px solid var(--iwb-line); background: linear-gradient(180deg, rgba(255,255,255,.035), rgba(255,255,255,.018)); cursor: pointer; transition: border-color .16s, background .16s, box-shadow .16s, transform .16s; min-height: 120px; display: flex; flex-direction: column; gap: 6px; }\r
    .iwb-slot.compact { min-height: 0; padding: 9px 10px; gap: 5px; background: rgba(255,255,255,.018); }\r
    .iwb-slot-grid.single { grid-template-columns: 1fr; }\r
    .iwb-slot.required { min-height: 150px; }\r
    .iwb-slot-upload { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; border: 1px dashed rgba(139,124,246,.42); border-radius: 11px; background: linear-gradient(180deg, rgba(139,124,246,.12), rgba(139,124,246,.06)); color: #e2ddff; cursor: pointer; padding: 18px 10px; text-align: center; font-size: 12px; font-weight: 600; transition: border-color .16s, background .16s, color .16s, box-shadow .16s; }\r
    .iwb-slot-upload:hover { border-color: rgba(139,124,246,.8); background: linear-gradient(180deg, rgba(139,124,246,.2), rgba(93,131,244,.1)); color: #fff; box-shadow: 0 4px 14px rgba(0,0,0,.14); }\r
    .iwb-slot-upload-sub { font-size: 10px; font-weight: 400; color: var(--iwb-faint); }\r
    .iwb-slot-more { margin-top: 12px; border: 1px solid var(--iwb-line); border-radius: 10px; padding: 9px 10px; background: rgba(255,255,255,.02); }\r
    .iwb-slot-more summary { cursor: pointer; font-size: 11px; color: var(--iwb-muted); font-weight: 600; user-select: none; }\r
    .iwb-slot-more .iwb-slot-grid { margin-top: 9px; }\r
    .iwb-slot:hover { border-color: var(--iwb-line-2); transform: translateY(-1px); box-shadow: 0 6px 18px rgba(0,0,0,.16); }\r
    .iwb-slot.active { border-color: rgba(139,124,246,.78); background: linear-gradient(180deg, rgba(139,124,246,.14), rgba(139,124,246,.055)); box-shadow: 0 0 0 1px rgba(139,124,246,.22) inset, 0 5px 16px rgba(0,0,0,.14); }\r
    .iwb-slot-head { display: flex; align-items: center; gap: 6px; }\r
    .iwb-slot-label { font-weight: 700; font-size: 12px; }\r
    .iwb-slot-badge { font-size: 9px; padding: 1px 5px; border-radius: 999px; color: var(--iwb-muted); background: rgba(255,255,255,.05); }\r
    .iwb-slot-badge.req { color: #ffd1a1; background: rgba(242,179,95,.13); }\r
    .iwb-slot-count { margin-left: auto; color: var(--iwb-faint); font-size: 10px; }\r
    .iwb-slot-hint { font-size: 11px; color: var(--iwb-faint); line-height: 1.4; }\r
    .iwb-slot-empty { flex: 1; display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 4px; text-align: center; color: var(--iwb-faint); font-size: 11px; border: 1px dashed rgba(255,255,255,.12); border-radius: 8px; padding: 10px 6px; }\r
    .iwb-slot-empty.compact-add { flex: 0 0 auto; min-height: 27px; padding: 4px 7px; gap: 5px; color: var(--iwb-muted); font-size: 11px; cursor: pointer; background: rgba(255,255,255,.02); transition: color .15s, border-color .15s, background .15s; }\r
    .iwb-slot-empty.compact-add:hover { color: #e2ddff; border-color: rgba(139,124,246,.5); background: rgba(139,124,246,.08); }\r
    .iwb-ref-list { display: flex; flex-direction: column; gap: 5px; }\r
    .iwb-ref-card { display: flex; align-items: center; gap: 7px; padding: 4px; border-radius: 9px; border: 1px solid transparent; background: rgba(0,0,0,.24); transition: border-color .16s, background .16s; }\r
    .iwb-ref-card:hover { background: rgba(0,0,0,.32); border-color: var(--iwb-line); }\r
    .iwb-ref-thumb { width: 36px; height: 36px; border-radius: 6px; overflow: hidden; background: #0a0c11; flex-shrink: 0; }\r
    .iwb-ref-thumb .iwb-img { width: 100%; height: 100%; object-fit: cover; }\r
    .iwb-ref-text { min-width: 0; flex: 1; }\r
    .iwb-ref-name { font-size: 11px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }\r
    .iwb-ref-sub { font-size: 10px; color: var(--iwb-faint); margin-top: 1px; }\r
    .iwb-ref-remove { width: 22px; height: 22px; border: 0; border-radius: 6px; background: transparent; color: var(--iwb-muted); cursor: pointer; display: inline-flex; align-items: center; justify-content: center; transition: color .15s, background .15s; }\r
    .iwb-ref-remove:hover { color: var(--iwb-bad); background: rgba(255,108,124,.14); }\r
\r
    .iwb-tips { margin-top: 12px; border-radius: 11px; background: rgba(255,255,255,.02); border: 1px solid var(--iwb-line); }\r
    .iwb-tips-title { font-size: 11px; font-weight: 700; color: var(--iwb-muted); padding: 9px 12px; cursor: pointer; user-select: none; list-style: none; display: flex; align-items: center; gap: 6px; }\r
    .iwb-tips-title::-webkit-details-marker { display: none; }\r
    .iwb-tips-title::before { content: '\u25B8'; font-size: 10px; color: var(--iwb-faint); transition: transform .15s; }\r
    .iwb-tips[open] .iwb-tips-title::before { transform: rotate(90deg); }\r
    .iwb-tips-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 7px 14px; padding: 0 12px 11px; }\r
    .iwb-tip { font-size: 11px; line-height: 1.5; color: var(--iwb-faint); }\r
    .iwb-tip b { color: var(--iwb-muted); margin-right: 4px; }\r
\r
    .iwb-right .iwb-section-head { padding: 12px 14px 5px; }\r
    .iwb-prompt-form { padding: 7px 14px 13px; overflow-y: auto; display: flex; flex-direction: column; gap: 12px; flex: 1; min-height: 0; }\r
    .iwb-prompt-footer { flex-shrink: 0; padding: 11px 14px 12px; border-top: 1px solid var(--iwb-line); background: linear-gradient(180deg, #12161f, #0f131b); display: flex; flex-direction: column; gap: 9px; box-shadow: 0 -6px 18px rgba(0,0,0,.1); }\r
    .iwb-field { display: flex; flex-direction: column; gap: 6px; min-width: 0; }\r
    .iwb-field-label { font-size: 11px; color: var(--iwb-muted); font-weight: 600; letter-spacing: .15px; }\r
    .iwb-field-hint { font-size: 11px; color: var(--iwb-faint); line-height: 1.45; }\r
    .iwb-role-assoc { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; border: 1px solid var(--iwb-line); border-radius: 10px; padding: 8px 10px; background: rgba(141,133,255,.055); margin-bottom: 10px; }\r
    .iwb-role-assoc-label { font-size: 11px; font-weight: 600; color: #d6d1ff; }\r
    .iwb-role-assoc-select { width: auto; min-width: 150px; max-width: 240px; padding: 5px 8px; font-size: 12px; }\r
    .iwb-role-assoc-hint { font-size: 11px; color: var(--iwb-muted); }\r
    .iwb-textarea { resize: vertical; min-height: 110px; line-height: 1.55; }\r
    .iwb-aspect-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; }\r
    .iwb-aspect-grid.compact { grid-template-columns: repeat(7, 1fr); gap: 4px; }\r
    .iwb-aspect-grid.compact .iwb-aspect-btn { padding: 5px 1px; gap: 3px; }\r
    .iwb-aspect-grid.compact .iwb-aspect-shape-wrap { height: 20px; }\r
    .iwb-aspect-grid.compact .iwb-aspect-label { font-size: 10px; }\r
    .iwb-simple-advanced { border: 1px solid var(--iwb-line); border-radius: 10px; padding: 9px 10px; background: rgba(255,255,255,.02); }\r
    .iwb-simple-advanced summary { cursor: pointer; font-size: 11px; color: var(--iwb-muted); font-weight: 600; user-select: none; }\r
    .iwb-simple-advanced-body { display: flex; flex-direction: column; gap: 10px; margin-top: 9px; }\r
    .iwb-aspect-btn { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; padding: 7px 2px; border-radius: 9px; border: 1px solid var(--iwb-line); background: rgba(255,255,255,.025); color: var(--iwb-muted); cursor: pointer; transition: color .16s, border-color .16s, background .16s, box-shadow .16s, transform .12s; }\r
    .iwb-aspect-btn:hover { color: var(--iwb-text); border-color: var(--iwb-line-2); background: rgba(255,255,255,.055); transform: translateY(-1px); }\r
    .iwb-aspect-btn.active { color: #e7e3ff; border-color: rgba(139,124,246,.78); background: linear-gradient(180deg, rgba(139,124,246,.22), rgba(139,124,246,.1)); box-shadow: 0 0 0 1px rgba(139,124,246,.18) inset; }\r
    .iwb-aspect-shape-wrap { height: 24px; display: flex; align-items: center; justify-content: center; }\r
    .iwb-aspect-shape { display: block; border-radius: 2px; border: 1.5px solid currentColor; }\r
    .iwb-aspect-label { font-size: 10px; }\r
    .iwb-edit-kind { display: flex; padding: 3px; gap: 3px; border-radius: 9px; border: 1px solid var(--iwb-line); background: rgba(0,0,0,.22); }\r
    .iwb-edit-kind-btn { flex: 1; height: 26px; border: 0; border-radius: 6px; background: transparent; color: var(--iwb-muted); font-size: 11px; cursor: pointer; transition: background .15s, color .15s; }\r
    .iwb-edit-kind-btn:hover { color: var(--iwb-text); }\r
    .iwb-edit-kind-btn.active { color: #fff; background: linear-gradient(135deg, rgba(139,124,246,.34), rgba(93,131,244,.24)); box-shadow: inset 0 0 0 1px rgba(139,124,246,.35); }\r
    .iwb-gen-options { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }\r
    .iwb-seg { display: flex; gap: 2px; padding: 2px; border: 1px solid var(--iwb-line); border-radius: 9px; overflow: hidden; background: rgba(0,0,0,.24); }\r
    .iwb-seg-btn { flex: 1; height: 26px; border: 0; border-radius: 7px; background: transparent; color: var(--iwb-muted); cursor: pointer; font-size: 11px; transition: color .15s, background .15s, box-shadow .15s; }\r
    .iwb-seg-btn:hover { color: var(--iwb-text); background: rgba(255,255,255,.05); }\r
    .iwb-seg-btn.active { background: linear-gradient(135deg, rgba(139,124,246,.38), rgba(93,131,244,.26)); color: #fff; box-shadow: inset 0 0 0 1px rgba(139,124,246,.4); }\r
    .iwb-toggle { display: flex; align-items: center; gap: 7px; padding: 8px 10px; border-radius: 9px; border: 1px solid var(--iwb-line); background: rgba(255,255,255,.018); color: var(--iwb-muted); cursor: pointer; text-align: left; font-size: 11px; transition: color .16s, border-color .16s, background .16s; }\r
    .iwb-toggle:hover { color: var(--iwb-text); border-color: var(--iwb-line-2); background: rgba(255,255,255,.05); }\r
    .iwb-toggle-dot { width: 9px; height: 9px; border-radius: 50%; border: 1.5px solid currentColor; }\r
    .iwb-toggle.active { color: #c9f4eb; border-color: rgba(98,214,196,.45); background: rgba(98,214,196,.1); }\r
    .iwb-toggle.active .iwb-toggle-dot { background: var(--iwb-accent-2); border-color: var(--iwb-accent-2); }\r
    .iwb-note { font-size: 10px; color: var(--iwb-warn); line-height: 1.5; }\r
    .iwb-validation { font-size: var(--iwb-text-xs); line-height: 1.55; padding: 7px 9px; }\r
    .iwb-preview-box { border: 1px solid var(--iwb-line); border-radius: 9px; background: rgba(0,0,0,.14); padding: 7px 9px; }\r
    .iwb-preview-box summary { cursor: pointer; font-size: 11px; color: var(--iwb-muted); display: flex; align-items: center; justify-content: space-between; gap: 8px; }\r
    .iwb-preview-len { color: var(--iwb-faint); font-size: 10px; }\r
    .iwb-prompt-pre { white-space: pre-wrap; word-break: break-word; font-family: inherit; font-size: 10.5px; line-height: 1.5; color: var(--iwb-muted); background: rgba(0,0,0,.22); border-radius: 6px; padding: 7px; margin: 7px 0 0; max-height: 160px; overflow: auto; }\r
    .iwb-preview-sub { font-size: 10px; color: var(--iwb-faint); margin-top: 6px; }\r
    .iwb-templates { border: 1px solid var(--iwb-line); border-radius: 9px; background: rgba(255,255,255,.02); padding: 7px 9px; }\r
    .iwb-templates > summary { cursor: pointer; font-size: 11px; color: var(--iwb-muted); font-weight: 600; user-select: none; display: flex; align-items: center; justify-content: flex-start; gap: 6px; list-style: none; }\r
    .iwb-templates > summary::-webkit-details-marker { display: none; }\r
    .iwb-templates > summary::before { content: '\u25B8'; font-size: 10px; color: var(--iwb-faint); transition: transform .15s; }\r
    .iwb-templates > summary .iwb-preview-len { margin-left: auto; }\r
    .iwb-templates[open] > summary::before { transform: rotate(90deg); }\r
    .iwb-templates-body { display: flex; flex-direction: column; gap: 7px; margin-top: 8px; }\r
    .iwb-template-list { display: flex; flex-direction: column; gap: 5px; max-height: 190px; overflow-y: auto; }\r
    .iwb-template-row { display: flex; align-items: center; gap: 5px; padding: 5px 6px; border-radius: 8px; border: 1px solid var(--iwb-line); background: rgba(255,255,255,.025); }\r
    .iwb-template-main { flex: 1; min-width: 0; cursor: pointer; }\r
    .iwb-template-name { font-size: 11px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }\r
    .iwb-template-meta { font-size: 9.5px; color: var(--iwb-faint); margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }\r
    .iwb-gen-actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }\r
    .iwb-gen-actions > .iwb-btn:not(.big) { height: 38px; padding: 0 10px; }\r
    .iwb-job-line { display: flex; align-items: center; gap: 7px; color: var(--iwb-muted); font-size: 11px; }\r
    .iwb-foot-hint { font-size: 10px; color: var(--iwb-faint); line-height: 1.5; }\r
\r
    .iwb-live-row { display: flex; overflow-x: auto; }\r
    .iwb-live-card { flex-shrink: 0; }\r
    .iwb-live-card .iwb-img { width: 100%; object-fit: cover; display: block; }\r
    .iwb-live-ph { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 7px; color: var(--iwb-faint); font-size: var(--iwb-text-xs); }\r
    .iwb-live-err { padding: 5px 7px; font-size: var(--iwb-text-2xs); }\r
    .iwb-result-card { display: flex; }\r
    .iwb-result-roles { font-size: 10px; color: var(--iwb-accent); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }\r
    .iwb-rb-detail-roles { margin-top: 6px; white-space: normal; font-size: 10.5px; }\r
    .iwb-result-top { display: flex; gap: 4px; min-width: 0; }\r
    .iwb-result-top .iwb-result-prompt { flex: 1; min-width: 0; }\r
    .iwb-result-fav { flex-shrink: 0; padding: 0; border: 0; border-radius: var(--iwb-radius-xs); background: transparent; cursor: pointer; font-size: var(--iwb-text-md); transition: color .15s, background .15s; }\r
    .iwb-result-fav:hover { color: var(--iwb-text); background: var(--iwb-surface); }\r
    .iwb-result-fav.on { color: var(--iwb-warn); }\r
    .iwb-result-media { display: flex; align-items: center; justify-content: center; }\r
    .iwb-result-media .iwb-img { width: 100%; height: 100%; object-fit: cover; cursor: zoom-in; transition: transform .25s ease; }\r
    .iwb-result-card:hover .iwb-result-media .iwb-img { transform: scale(1.025); }\r
    .iwb-result-fail { color: var(--iwb-faint); display: flex; flex-direction: column; align-items: center; gap: 5px; font-size: var(--iwb-text-xs); }\r
    .iwb-result-body { display: flex; flex-direction: column; }\r
    .iwb-result-prompt { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }\r
    .iwb-result-error { line-height: 1.4; max-height: 28px; overflow: hidden; overflow-wrap: anywhere; }\r
    .iwb-result-meta { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }\r
    .iwb-result-actions { display: flex; }\r
    .iwb-result-more-summary { list-style: none; cursor: pointer; user-select: none; display: flex; align-items: center; gap: 4px; transition: color .15s; }\r
    .iwb-result-more-summary::-webkit-details-marker { display: none; }\r
    .iwb-result-more-summary::before { content: '\u25B8'; font-size: 9px; transition: transform .15s; }\r
    .iwb-result-more[open] .iwb-result-more-summary::before { transform: rotate(90deg); }\r
    .iwb-result-more-menu { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); }\r
    .iwb-result-more-menu .iwb-btn { width: 100%; }\r
    .iwb-result-more-menu .iwb-btn:last-child:nth-child(odd) { grid-column: 1 / -1; }\r
    .iwb-history-more { display: flex; justify-content: center; }\r
    .iwb-empty, .iwb-chat-empty, .iwb-search-empty, .iwb-rb-empty { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; text-align: center; color: var(--iwb-muted); font-size: var(--iwb-text-sm); line-height: 1.6; }\r
    .iwb-empty { padding: 20px 12px; }\r
    .iwb-empty-sub { color: var(--iwb-faint); font-size: var(--iwb-text-xs); line-height: 1.55; margin-top: 2px; }\r
    .iwb-img-ph { width: 100%; height: 100%; display: flex; align-items: center; justify-content: center; }\r
\r
    .iwb-modal-overlay, .iwb-lightbox { position: fixed; inset: 0; z-index: var(--iwb-z-modal); display: flex; align-items: center; justify-content: center; padding: 22px; overflow-y: auto; animation: iwb-fade .16s ease-out; }\r
    .iwb-modal { width: min(760px, 100%); max-width: 100%; max-height: min(86vh, 820px); display: flex; flex-direction: column; overflow: hidden; color: var(--iwb-text); animation: iwb-pop .18s ease-out; }\r
    .iwb-modal-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; border-bottom: 1px solid var(--iwb-line); flex-shrink: 0; }\r
    .iwb-modal-head > div:first-child { min-width: 0; flex: 1; }\r
    .iwb-modal-head > .iwb-icon-btn { flex-shrink: 0; }\r
    .iwb-modal-title { line-height: 1.35; }\r
    .iwb-modal-sub { font-size: var(--iwb-text-xs); line-height: 1.5; margin-top: 3px; }\r
    .iwb-modal-body { overflow-y: auto; overscroll-behavior: contain; display: flex; flex-direction: column; gap: 12px; }\r
    .iwb-modal-loading { padding: 30px 18px; color: var(--iwb-muted); text-align: center; }\r
    .iwb-modal-foot { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; border-top: 1px solid var(--iwb-line); flex-shrink: 0; }\r
    .iwb-modal-foot > .iwb-foot-note { flex: 1 1 220px; min-width: 0; }\r
    .iwb-modal-foot > .iwb-row { margin-left: auto; flex-wrap: wrap; justify-content: flex-end; }\r
    .iwb-preview-modal { width: min(860px, 100%); height: min(90vh, 920px); max-height: min(90vh, 920px); }\r
    .iwb-preview-modal .iwb-modal-body { flex: 1 1 auto; min-height: 0; overflow: hidden; align-items: stretch; gap: 8px; }\r
    .iwb-preview-img { flex: 1 1 0; min-height: 0; width: 100%; display: flex; align-items: center; justify-content: center; background: #090b10; border: 1px solid var(--iwb-line); border-radius: 12px; overflow: hidden; }\r
    .iwb-preview-img > .iwb-zoom { flex: 1 1 0; min-height: 0; width: 100%; height: 100%; }\r
    .iwb-zoom { position: relative; width: 100%; height: 100%; min-height: 0; display: flex; align-items: center; justify-content: center; overflow: hidden; touch-action: none; user-select: none; }\r
    .iwb-zoom-img { max-width: 100%; max-height: 100%; width: auto; height: auto; object-fit: contain; display: block; transform-origin: center center; will-change: transform; cursor: zoom-in; }\r
    .iwb-zoom.zoomed .iwb-zoom-img { cursor: grab; }\r
    .iwb-zoom.dragging .iwb-zoom-img { cursor: grabbing; }\r
    .iwb-zoom-loading { padding: 30px 40px; color: var(--iwb-muted); font-size: 12px; }\r
    .iwb-zoom-tools { position: absolute; left: 50%; bottom: 10px; transform: translateX(-50%); display: flex; align-items: center; gap: 2px; padding: 4px 5px; border-radius: 999px; background: rgba(10,13,19,.74); border: 1px solid rgba(255,255,255,.16); z-index: 3; }\r
    .iwb-zoom-btn { width: 26px; height: 26px; border-radius: 999px; border: 0; background: transparent; color: #e6e9f2; cursor: pointer; font-size: 15px; line-height: 1; display: flex; align-items: center; justify-content: center; padding: 0; }\r
    .iwb-zoom-btn:hover:not(:disabled) { background: rgba(255,255,255,.14); }\r
    .iwb-zoom-btn:disabled { opacity: .35; cursor: default; }\r
    .iwb-zoom-pct { min-width: 46px; height: 26px; padding: 0 6px; border: 0; border-radius: 999px; background: transparent; color: #e6e9f2; font-size: 11px; cursor: pointer; }\r
    .iwb-zoom-pct:hover { background: rgba(255,255,255,.14); }\r
    .iwb-preview-desc { flex: 0 0 auto; width: 100%; font-size: 12px; line-height: 1.6; color: var(--iwb-muted); white-space: pre-wrap; word-break: break-word; max-height: 84px; overflow-y: auto; }\r
    .iwb-compare-modal { width: min(980px, 100%); }\r
    .iwb-compare-body { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 12px; }\r
    .iwb-compare-col { display: flex; flex-direction: column; gap: 7px; min-width: 0; }\r
    .iwb-compare-img { background: #090b10; border: 1px solid var(--iwb-line); border-radius: 10px; overflow: hidden; min-height: 180px; display: flex; align-items: center; justify-content: center; }\r
    .iwb-compare-img .iwb-img { width: 100%; max-height: 420px; object-fit: contain; display: block; }\r
    .iwb-compare-prompt { font-size: 11px; line-height: 1.5; color: var(--iwb-muted); max-height: 66px; overflow: auto; }\r
    .iwb-compare-diff { margin: 0 16px 16px; padding: 12px; border: 1px solid var(--iwb-line); border-radius: 12px; background: var(--iwb-surface-2); display: flex; flex-direction: column; gap: 9px; }\r
    .iwb-compare-diff-body { display: flex; flex-direction: column; gap: 9px; font-size: 11.5px; line-height: 1.55; }\r
    .iwb-compare-diff-summary { color: var(--iwb-text); }\r
    .iwb-compare-diff-dims { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 6px; }\r
    .iwb-compare-diff-dim { display: grid; grid-template-columns: 78px minmax(0, 1fr); gap: 4px 8px; padding: 7px 8px; border: 1px solid var(--iwb-line); border-radius: 9px; background: var(--iwb-panel); font-size: 10.5px; }\r
    .iwb-compare-diff-dim > span:nth-child(3) { grid-column: 1 / -1; color: var(--iwb-muted); }\r
    .iwb-task-modal { width: min(720px, 100%); }\r
    .iwb-task-list { display: flex; flex-direction: column; gap: 8px; }\r
    .iwb-task-row { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 9px 10px; border: 1px solid var(--iwb-line); border-radius: 10px; background: rgba(255,255,255,.025); }\r
    .iwb-task-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 4px; }\r
    .iwb-task-stage { font-size: 11px; color: var(--iwb-text); word-break: break-word; }\r
    .iwb-task-actions { display: flex; flex-direction: column; gap: 4px; flex-shrink: 0; }\r
    @media (max-width: 760px) { .iwb-compare-body { grid-template-columns: 1fr; } .iwb-task-row { align-items: flex-start; flex-direction: column; } .iwb-task-actions { flex-direction: row; } }\r
    .iwb-foot-note { font-size: 10px; color: var(--iwb-faint); }\r
    .iwb-provider-card { display: flex; align-items: center; gap: 11px; padding: 10px 12px; border: 1px solid transparent; }\r
    .iwb-provider-icon { width: 34px; height: 34px; display: flex; align-items: center; justify-content: center; flex-shrink: 0; }\r
    .iwb-provider-title { font-size: 12px; font-weight: 700; }\r
    .iwb-provider-desc { font-size: 10.5px; color: var(--iwb-muted); margin-top: 2px; line-height: 1.45; }\r
    .iwb-config-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 11px 13px; }\r
    .iwb-config-grid.iwb-config-grid-basic { grid-template-columns: 1fr; }\r
    .iwb-config-grid-inner { margin-top: 10px; }\r
    .iwb-config-section { border: 1px solid var(--iwb-line); border-radius: 11px; padding: 9px 11px; background: rgba(255,255,255,.02); margin-top: 10px; }\r
    .iwb-config-section > summary { cursor: pointer; font-size: 12px; font-weight: 600; color: var(--iwb-muted); user-select: none; list-style: none; display: flex; align-items: center; gap: 7px; }\r
    .iwb-config-section > summary::-webkit-details-marker { display: none; }\r
    .iwb-config-section > summary::before { content: '\u25B8'; font-size: 10px; color: var(--iwb-faint); transition: transform .15s; }\r
    .iwb-config-section[open] > summary::before { transform: rotate(90deg); }\r
    .iwb-storage-body { display: flex; flex-direction: column; gap: 10px; margin-top: 10px; }\r
    .iwb-storage-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }\r
    .iwb-storage-title { font-size: 12px; font-weight: 600; color: var(--iwb-text); }\r
    .iwb-storage-source { font-size: 10px; color: var(--iwb-muted); }\r
    .iwb-storage-hint { font-size: 10px; color: var(--iwb-faint); line-height: 1.5; }\r
    .iwb-storage-current { font-size: 10px; color: var(--iwb-muted); line-height: 1.5; word-break: break-all; }\r
    .iwb-storage-stats { display: flex; flex-wrap: wrap; gap: 5px 10px; padding: 7px 8px; border-radius: 8px; border: 1px solid var(--iwb-line); background: rgba(0,0,0,.16); font-size: 10px; color: var(--iwb-muted); }\r
    .iwb-storage-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px 13px; }\r
    .iwb-check-row { display: flex; align-items: center; gap: 7px; font-size: 11px; color: var(--iwb-muted); cursor: pointer; grid-column: 1 / -1; }\r
    .iwb-check-row input { accent-color: #8b7cf6; }\r
    .iwb-probe-row { border-top: 1px solid var(--iwb-line); padding-top: 9px; }\r
    .iwb-result-banner { padding: 8px 10px; border-radius: 8px; font-size: 11px; line-height: 1.5; }\r
    .iwb-result-banner.ok { background: var(--iwb-ok-soft); border: 1px solid var(--iwb-ok); color: var(--iwb-ok); }\r
    .iwb-result-banner.bad { background: rgba(255,108,124,.1); border: 1px solid rgba(255,108,124,.25); color: #ffc0c7; }\r
\r
    .iwb-toast { position: fixed; left: 50%; bottom: 24px; transform: translateX(-50%); z-index: 2500; max-width: min(520px, 88vw); padding: 10px 15px; font-size: var(--iwb-text-sm); animation: iwb-toast-in .2s ease-out; }\r
    .iwb-global-toast { position: fixed; left: 50%; bottom: 28px; transform: translateX(-50%); z-index: var(--iwb-z-toast); max-width: min(560px, 88vw); padding: 10px 15px; font-size: var(--iwb-text-sm); line-height: 1.5; pointer-events: none; animation: iwb-toast-in .2s ease-out; }\r
    .iwb-error-banner { margin: 8px 16px 0; padding: 8px 10px; border-radius: 9px; background: rgba(255,108,124,.1); border: 1px solid rgba(255,108,124,.25); color: #ffc0c7; display: flex; align-items: center; justify-content: space-between; gap: 10px; font-size: 12px; }\r
    .iwb-loading { display: flex; align-items: center; justify-content: center; gap: 8px; padding: 20px; color: var(--iwb-muted); font-size: 12px; }\r
    .iwb-spinner { width: 13px; height: 13px; border-radius: 50%; border: 2px solid rgba(255,255,255,.2); border-top-color: var(--iwb-accent); animation: iwb-spin .8s linear infinite; display: inline-block; flex-shrink: 0; }\r
    @keyframes iwb-spin { to { transform: rotate(360deg); } }\r
    @keyframes iwb-fade { from { opacity: 0; } }\r
    @keyframes iwb-pop { from { opacity: 0; transform: translateY(8px) scale(.985); } }\r
    @keyframes iwb-toast-in { from { opacity: 0; transform: translate(-50%, 8px); } }\r
    .iwb-lightbox { z-index: var(--iwb-z-lightbox); }\r
    .iwb-lightbox-inner { width: min(92vw, 1200px); height: 86vh; max-width: 92vw; max-height: 86vh; display: flex; flex-direction: column; align-items: stretch; gap: 10px; }\r
    .iwb-lightbox-inner .iwb-zoom { flex: 1 1 0; min-height: 0; width: 100%; }\r
    .iwb-lightbox-inner .iwb-zoom-img { max-width: 100%; max-height: 100%; width: auto; height: auto; object-fit: contain; border-radius: 10px; box-shadow: 0 20px 70px rgba(0,0,0,.55); background: #0a0c11; }\r
    .iwb-lightbox-cap { color: var(--iwb-muted); font-size: 12px; max-width: 760px; text-align: center; line-height: 1.5; }\r
    .iwb-lightbox-close { position: absolute; top: 16px; right: 16px; z-index: 1; background: rgba(15,19,27,.7); }\r
    .iwb-lightbox-analyze { position: absolute; top: 16px; left: 16px; z-index: 1; }\r
\r
    .iwb-toolcard { border: 1px solid var(--iwb-line); border-radius: var(--iwb-radius-lg); background: var(--iwb-surface); color: var(--iwb-text); overflow: hidden; max-width: 420px; box-shadow: var(--iwb-shadow-sm); }\r
    .iwb-toolcard.pending { border-color: var(--iwb-warn); }\r
    .iwb-toolcard.error { border-color: var(--iwb-bad); }\r
    .iwb-tool-head { padding: 8px 10px; font-size: var(--iwb-text-xs); color: var(--iwb-muted); display: flex; align-items: center; gap: 7px; border-bottom: 1px solid var(--iwb-line); background: var(--iwb-surface-2); }\r
    .iwb-tool-head svg { color: var(--iwb-accent); flex-shrink: 0; }\r
    .iwb-toolcard.pending .iwb-tool-head svg { color: var(--iwb-warn); }\r
    .iwb-toolcard.error .iwb-tool-head svg { color: var(--iwb-bad); }\r
    .iwb-tool-media { background: var(--iwb-media-bg); }\r
    .iwb-tool-media img { display: block; width: 100%; max-height: 380px; object-fit: contain; }\r
    .iwb-tool-prompt { padding: 7px 10px; font-size: var(--iwb-text-xs); line-height: 1.5; color: var(--iwb-muted); }\r
    .iwb-tool-prompts { display: flex; flex-direction: column; gap: 4px; padding: 4px 10px 0; }\r
    .iwb-tool-prompts .iwb-tool-prompt { padding: 0; }\r
    .iwb-tool-foot { padding: 0 10px 8px; font-size: var(--iwb-text-2xs); color: var(--iwb-faint); }\r
    .iwb-tool-msg { padding: 9px 10px; font-size: var(--iwb-text-xs); line-height: 1.5; color: var(--iwb-muted); }\r
    .iwb-tool-msg.warn { color: var(--iwb-warn); }\r
    .iwb-tool-msg.error { color: var(--iwb-bad); }\r
    .iwb-tool-summary { padding: 8px 10px; font-size: var(--iwb-text-xs); color: var(--iwb-muted); line-height: 1.5; }\r
    .iwb-tool-media-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(120px, 1fr)); gap: 6px; padding: 8px; background: var(--iwb-media-bg); }\r
    .iwb-tool-thumb { aspect-ratio: 1 / 1; overflow: hidden; border-radius: var(--iwb-radius-sm); border: 1px solid var(--iwb-line); background: var(--iwb-surface-2); display: flex; align-items: center; justify-content: center; }\r
    .iwb-tool-thumb-img { width: 100%; height: 100%; object-fit: cover; display: block; }\r
    .iwb-tool-thumb-ph { color: var(--iwb-faint); }\r
    .iwb-tool-items { display: flex; flex-wrap: wrap; gap: 4px; padding: 6px 10px 2px; }\r
    .iwb-tool-item { padding: 2px 6px; border: 1px solid var(--iwb-line); border-radius: var(--iwb-radius-pill); background: var(--iwb-surface-2); color: var(--iwb-muted); font-size: var(--iwb-text-2xs); }\r
\r
    @container (max-width: 1080px) {\r
      .iwb-workspace { grid-template-columns: minmax(190px, 220px) minmax(0, 1fr) minmax(270px, 300px); gap: 10px; padding: 10px 12px 8px; }\r
      .iwb-workspace-no-shelf { grid-template-columns: minmax(0, 1fr) minmax(270px, 300px); }\r
      .iwb-asset-layout { grid-template-columns: minmax(190px, 220px) minmax(0, 1fr) minmax(270px, 300px); gap: 10px; padding: 10px 12px; }\r
      .iwb-library-layout { grid-template-columns: minmax(170px, 200px) minmax(0, 1fr) minmax(260px, 300px); gap: 10px; padding: 10px 12px 8px; }\r
      .iwb-role-layout { grid-template-columns: minmax(190px, 220px) minmax(0, 1fr) minmax(270px, 300px); gap: 10px; padding: 10px 12px; }\r
      .iwb-role-layout.iwb-role-simple { grid-template-columns: minmax(200px, 240px) minmax(0, 1fr); }\r
      .iwb-side-head { padding: 10px 10px 7px; }\r
      .iwb-search-row { padding: 0 10px 7px; }\r
      .iwb-chip-row { padding: 0 10px 7px; gap: 4px; }\r
      .iwb-shelf-list { padding: 0 8px 8px; }\r
      .iwb-slot-grid { grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 8px; }\r
      .iwb-canvas-inner { padding: 10px; }\r
      .iwb-results { margin: 0 12px 10px; }\r
      .iwb-library-grid { grid-template-columns: repeat(auto-fill, minmax(132px, 1fr)); gap: 8px; }\r
      .iwb-lib-toolbar { padding: 8px 10px; }\r
      .iwb-library-content { padding: 10px; }\r
      .iwb-lib-side-actions { padding: 0 10px 7px; }\r
      .iwb-lib-nav { padding: 0 8px 8px; }\r
      .iwb-modebar { padding: 7px 12px; }\r
    }\r
\r
    @media (max-width: 1100px) {\r
      .iwb-workspace, .iwb-workspace-no-shelf, .iwb-asset-layout, .iwb-role-layout, .iwb-library-layout { grid-template-columns: minmax(190px, 230px) minmax(0, 1fr); }\r
      .iwb-right { grid-column: 1 / -1; max-height: 360px; }\r
      .iwb-role-layout.iwb-role-simple { grid-template-columns: minmax(190px, 230px) minmax(0, 1fr); }\r
      .iwb-mode-goal { display: none; }\r
    }\r
    @media (max-width: 760px) {\r
      .iwb-workspace, .iwb-workspace-no-shelf, .iwb-asset-layout, .iwb-role-layout, .iwb-library-layout { grid-template-columns: 1fr; overflow-y: auto; }\r
      .iwb-side { max-height: 260px; }\r
      .iwb-canvas { min-height: 360px; }\r
      .iwb-right { grid-column: auto; }\r
      .iwb-role-main { min-height: 520px; }\r
      .iwb-workspace-switch { display: none; }\r
    }\r
\r
\r
    /* \u952E\u76D8\u7126\u70B9\u53EF\u89C1\u6027 */\r
    .iwb-root :is(button, [role="button"], a, summary):focus-visible,\r
    .iwb-toolcard :is(button, [role="button"], a, summary):focus-visible,\r
    .iwb-settings-page :is(button, [role="button"], a, summary):focus-visible,\r
    .iwb-global-toast :is(button, [role="button"], a, summary):focus-visible {\r
      outline: 2px solid var(--iwb-accent); outline-offset: 2px;\r
    }\r
    .iwb-root :is(input, select, textarea):focus-visible,\r
    .iwb-toolcard :is(input, select, textarea):focus-visible,\r
    .iwb-settings-page :is(input, select, textarea):focus-visible {\r
      outline: 2px solid var(--iwb-focus-ring); outline-offset: 1px;\r
    }\r
    .iwb-modal:focus, .iwb-lightbox:focus { outline: none; }\r
\r
    /* ---- Studio visual system ---- */\r
    .iwb-root button { cursor: pointer; }\r
    .iwb-root ::-webkit-scrollbar { width: 8px; height: 8px; }\r
    .iwb-root ::-webkit-scrollbar-thumb { background: var(--iwb-line-2); border: 2px solid transparent; background-clip: padding-box; border-radius: 99px; }\r
    .iwb-root ::-webkit-scrollbar-thumb:hover { background: var(--iwb-line-2); }\r
\r
    /* App chrome */\r
    .iwb-topbar {\r
      height: 54px; padding: 0 18px; gap: 12px; flex-shrink: 0;\r
      background: var(--iwb-glass); border-bottom: 1px solid var(--iwb-line);\r
      box-shadow: none; backdrop-filter: blur(22px); position: relative; z-index: 5;\r
    }\r
    .iwb-brand { flex: 1 1 0; gap: 10px; min-width: 0; }\r
    .iwb-logo { width: 28px; height: 28px; border-radius: var(--iwb-radius-md); background: var(--iwb-text); color: var(--iwb-bg); border: 0; box-shadow: none; }\r
    .iwb-title { font-size: var(--iwb-text-md); font-weight: 650; letter-spacing: -.01em; }\r
    .iwb-subtitle { display: none; }\r
    .iwb-top-actions { flex: 1 1 0; justify-content: flex-end; gap: 6px; }\r
    .iwb-top-actions .iwb-btn { height: 32px; padding: 0 10px; border-radius: var(--iwb-radius-md); font-size: var(--iwb-text-sm); }\r
    .iwb-top-actions .iwb-btn.iwb-task-entry { padding: 0 9px; border: 0; }\r
    .iwb-workspace-switch { padding: 3px; gap: 2px; border-radius: var(--iwb-radius-md); background: var(--iwb-surface); border: 1px solid var(--iwb-line); box-shadow: none; }\r
    .iwb-ws-btn { height: 28px; padding: 0 12px; border-radius: var(--iwb-radius-sm); color: var(--iwb-muted); font-size: var(--iwb-text-sm); font-weight: 500; transition: background .18s, color .18s; }\r
    .iwb-ws-btn:hover { color: var(--iwb-text); background: transparent; }\r
    .iwb-ws-btn:active { transform: none; }\r
    .iwb-ws-btn.active { color: var(--iwb-cta-fg); background: var(--iwb-cta-bg); box-shadow: none; font-weight: 600; }\r
    .iwb-btn.iwb-task-entry { height: 32px; padding: 0 9px; border: 0; background: transparent; color: var(--iwb-muted); box-shadow: none; }\r
    .iwb-btn.iwb-task-entry:hover:not(:disabled) { background: var(--iwb-surface); border-color: transparent; color: var(--iwb-text); box-shadow: none; transform: none; }\r
    .iwb-btn.iwb-task-entry.active { color: var(--iwb-accent); background: var(--iwb-accent-soft); border-color: transparent; }\r
    .iwb-task-count { background: var(--iwb-accent); color: #fff; box-shadow: none; }\r
    .iwb-top-divider { height: 18px; background: var(--iwb-line); }\r
    .iwb-status-pill { height: 32px; padding: 0 10px; border-radius: var(--iwb-radius-md); background: var(--iwb-surface); border: 1px solid var(--iwb-line); color: var(--iwb-muted); max-width: 300px; box-shadow: none; }\r
    .iwb-status-pill:hover { background: var(--iwb-surface-2); border-color: var(--iwb-line-2); color: var(--iwb-text); box-shadow: none; transform: none; }\r
    .iwb-status-pill.warn { border-color: var(--iwb-warn); }\r
    .iwb-status-provider { max-width: 170px; }\r
    .iwb-status-gear { color: var(--iwb-faint); }\r
    .iwb-status-pill:hover .iwb-status-gear { color: var(--iwb-text); transform: none; }\r
    .iwb-status-dot { width: 6px; height: 6px; box-shadow: none; }\r
    .iwb-status-dot.ok { background: var(--iwb-ok); box-shadow: 0 0 0 3px rgba(74,222,128,.12); }\r
    .iwb-status-dot.bad { background: var(--iwb-bad); box-shadow: 0 0 0 3px rgba(251,113,133,.12); }\r
    .iwb-key-ok { color: var(--iwb-muted); }\r
    .iwb-key-bad { color: var(--iwb-warn); }\r
    .iwb-icon-btn { border: 0; background: transparent; border-radius: 9px; color: var(--iwb-muted); box-shadow: none; }\r
    .iwb-icon-btn:hover:not(:disabled) { background: var(--iwb-surface); border: 0; color: var(--iwb-text); transform: none; box-shadow: none; }\r
    .iwb-icon-btn:active:not(:disabled) { transform: none; }\r
    .iwb-icon-btn.tiny { width: 28px; height: 28px; border-radius: 8px; }\r
    .iwb-icon-btn.tiny.danger { border: 1px solid var(--iwb-line); background: transparent; }\r
\r
    @container (max-width: 1120px) {\r
      .iwb-topbar { padding: 0 14px; gap: 10px; }\r
      .iwb-ws-btn { padding: 0 9px; }\r
      .iwb-top-actions { gap: 6px; }\r
      .iwb-status-pill { max-width: 270px; padding: 0 9px; }\r
      .iwb-top-tools .iwb-btn { width: 34px; padding: 0; justify-content: center; }\r
      .iwb-top-tools .iwb-top-label { display: none; }\r
      .iwb-top-tools .iwb-budget-open { width: auto; padding: 0 9px; }\r
      .iwb-top-tools .iwb-budget-open-label { display: inline; max-width: 92px; }\r
    }\r
    @container (max-width: 980px) {\r
      .iwb-brand > .iwb-tx { display: none; }\r
      .iwb-status-pill .iwb-key-ok, .iwb-status-pill .iwb-key-bad { display: none; }\r
      .iwb-ws-btn { padding: 0 7px; font-size: var(--iwb-text-xs); gap: 4px; }\r
      .iwb-task-label { max-width: 90px; }\r
      .iwb-top-actions, .iwb-top-tools, .iwb-top-status { gap: 4px; }\r
      .iwb-top-tools .iwb-budget-open { width: 34px; padding: 0; }\r
      .iwb-top-tools .iwb-budget-open-label { display: none; }\r
      .iwb-status-provider { max-width: 132px; }\r
    }\r
\r
    /* Primitives */\r
    .iwb-btn { height: 34px; padding: 0 13px; border-radius: var(--iwb-radius-md); border: 1px solid var(--iwb-line); background: var(--iwb-surface-2); color: var(--iwb-text); font-weight: 500; box-shadow: none; transition: background var(--iwb-duration-base), border-color var(--iwb-duration-base), color var(--iwb-duration-base); }\r
    .iwb-btn:hover:not(:disabled) { background: var(--iwb-surface); border-color: var(--iwb-line-2); color: var(--iwb-text); transform: none; box-shadow: none; }\r
    .iwb-btn:active:not(:disabled) { transform: none; filter: brightness(.97); box-shadow: none; }\r
    .iwb-btn:disabled { opacity: .42; cursor: not-allowed; }\r
    .iwb-btn.active { color: var(--iwb-accent); background: var(--iwb-accent-soft); border-color: var(--iwb-accent); }\r
    .iwb-btn.primary { background: var(--iwb-cta-bg); border-color: transparent; color: var(--iwb-cta-fg); font-weight: 600; box-shadow: none; }\r
    .iwb-btn.primary:hover:not(:disabled) { background: var(--iwb-cta-bg); border-color: transparent; color: var(--iwb-cta-fg); filter: brightness(1.06); transform: none; box-shadow: none; }\r
    .iwb-btn.primary:active:not(:disabled) { filter: brightness(.92); }\r
    .iwb-btn-soft { color: var(--iwb-accent); border-color: transparent; background: var(--iwb-accent-soft); }\r
    .iwb-btn-soft:hover:not(:disabled) { background: var(--iwb-accent-soft); border-color: var(--iwb-accent); color: var(--iwb-accent); }\r
    .iwb-btn.danger { color: var(--iwb-bad); border-color: var(--iwb-line); background: transparent; }\r
    .iwb-btn.danger:hover:not(:disabled) { background: var(--iwb-surface); border-color: var(--iwb-bad); color: var(--iwb-bad); }\r
    .iwb-btn.danger.active:not(.confirm) { color: var(--iwb-bad); background: var(--iwb-bad-soft); border-color: var(--iwb-bad); }\r
    .iwb-btn.danger.confirm { background: var(--iwb-bad); border-color: transparent; color: #fff; box-shadow: none; }\r
    .iwb-btn.small { height: 30px; padding: 0 10px; font-size: var(--iwb-text-sm); border-radius: var(--iwb-radius-sm); }\r
    .iwb-btn.tiny { height: 26px; padding: 0 8px; font-size: var(--iwb-text-xs); border-radius: var(--iwb-radius-sm); }\r
    .iwb-btn.big { height: 42px; font-size: var(--iwb-text-md); letter-spacing: 0; }\r
    .iwb-link { color: var(--iwb-accent); text-decoration: none; }\r
    .iwb-link:hover { text-decoration: underline; text-underline-offset: 2px; }\r
    .iwb-chip { background: transparent; border: 1px solid var(--iwb-line); color: var(--iwb-muted); padding: 5px 10px; border-radius: var(--iwb-radius-pill); font-size: var(--iwb-text-xs); box-shadow: none; }\r
    .iwb-chip:hover:not(:disabled) { background: var(--iwb-surface-2); border-color: var(--iwb-line-2); color: var(--iwb-text); }\r
    .iwb-chip.active { background: var(--iwb-text); border-color: transparent; color: var(--iwb-bg); box-shadow: none; }\r
    .iwb-chip:disabled { opacity: .42; cursor: not-allowed; }\r
    .iwb-pill { font-weight: 500; }\r
    .iwb-pill.ok { color: var(--iwb-ok); background: transparent; border-color: var(--iwb-ok); }\r
    .iwb-pill.lock, .iwb-pill.warn { color: var(--iwb-warn); background: transparent; border-color: var(--iwb-warn); }\r
    .iwb-input, .iwb-textarea { width: 100%; outline: none; background: var(--iwb-surface-2); border: 1px solid var(--iwb-line); border-radius: var(--iwb-radius-md); padding: 9px 11px; color: var(--iwb-text); box-shadow: none; transition: border-color .16s, box-shadow .16s, background .16s; }\r
    .iwb-input:hover, .iwb-textarea:hover { border-color: var(--iwb-line-2); background: var(--iwb-surface-2); }\r
    .iwb-input:focus, .iwb-textarea:focus { border-color: var(--iwb-accent); background: var(--iwb-surface-2); box-shadow: 0 0 0 3px var(--iwb-accent-soft); }\r
    .iwb-input:disabled, .iwb-textarea:disabled, select.iwb-input:disabled { opacity: .5; cursor: not-allowed; background: var(--iwb-surface-2); }\r
    .iwb-input::placeholder, .iwb-textarea::placeholder { color: var(--iwb-faint); }\r
    .iwb-input.small { padding: 6px 9px; font-size: var(--iwb-text-sm); border-radius: var(--iwb-radius-sm); }\r
    .iwb-search-box > svg { color: var(--iwb-faint); left: 10px; }\r
    .iwb-search-box .iwb-search-input { height: 34px; padding-left: 30px; padding-right: 30px; border-radius: var(--iwb-radius-md); background: var(--iwb-surface-2); border: 1px solid transparent; }\r
    .iwb-search-box .iwb-search-input:focus { background: var(--iwb-surface); border-color: var(--iwb-accent); box-shadow: 0 0 0 3px var(--iwb-accent-soft); }\r
    .iwb-search-box .iwb-search-clear { right: 4px; width: 24px; height: 24px; background: transparent; color: var(--iwb-faint); }\r
    .iwb-search-box .iwb-search-clear:hover { background: var(--iwb-surface); color: var(--iwb-text); }\r
\r
    /* Creation mode tabs */\r
    .iwb-modebar { height: auto; min-height: 46px; padding: 8px 20px 2px; background: transparent; border-bottom: 0; align-items: center; gap: 12px; }\r
    .iwb-mode-tabs { gap: 2px; padding: 3px; height: 38px; align-items: center; background: var(--iwb-surface); border: 1px solid var(--iwb-line); border-radius: var(--iwb-radius-md); overflow-x: auto; }\r
    .iwb-mode-tab { height: 30px; padding: 0 11px; border: 0; border-radius: var(--iwb-radius-sm); background: transparent; color: var(--iwb-muted); font-weight: 500; gap: 6px; white-space: nowrap; }\r
    .iwb-mode-tab:hover { color: var(--iwb-text); background: transparent; }\r
    .iwb-mode-tab:active { transform: none; }\r
    .iwb-mode-tab.active { color: var(--iwb-accent); background: var(--iwb-accent-soft); border: 0; box-shadow: none; }\r
    .iwb-mode-goal { align-self: center; color: var(--iwb-faint); font-size: var(--iwb-text-xs); margin-left: auto; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 48%; }\r
\r
    /* Workspace surfaces */\r
    .iwb-workspace {\r
      margin: 0; border: 0; border-radius: 0; padding: 10px 20px 12px; gap: 16px;\r
      background-color: transparent;\r
      background-image: radial-gradient(var(--iwb-dot) 1px, transparent 1px);\r
      background-size: 22px 22px;\r
      overflow: hidden; flex: 1; min-height: 0;\r
    }\r
    .iwb-asset-layout { padding: 0; gap: 12px; background: transparent; }\r
    .iwb-workspace > .iwb-side, .iwb-library-layout > .iwb-side, .iwb-role-layout > .iwb-side,\r
    .iwb-workspace > .iwb-right, .iwb-library-layout > .iwb-lib-detail, .iwb-role-layout > .iwb-role-main {\r
      background: var(--iwb-glass); border: 1px solid var(--iwb-line); border-radius: var(--iwb-radius-xl); overflow: hidden;\r
      box-shadow: var(--iwb-shadow); backdrop-filter: blur(22px);\r
    }\r
    .iwb-workspace > .iwb-canvas { background: transparent; border: 0; border-radius: 0; box-shadow: none; }\r
    .iwb-library-layout, .iwb-role-layout { margin: 0; border: 0; border-radius: 0; background: var(--iwb-bg); padding: 12px 20px 16px; gap: 16px; overflow: hidden; }\r
    .iwb-library-layout > .iwb-side, .iwb-role-layout > .iwb-side,\r
    .iwb-library-layout > .iwb-lib-detail, .iwb-role-layout > .iwb-role-main {\r
      background: var(--iwb-surface); backdrop-filter: none; box-shadow: none;\r
    }\r
    .iwb-library-layout > .iwb-lib-main { background: transparent; border: 0; border-radius: 0; box-shadow: none; }\r
    .iwb-asset-layout > .iwb-side, .iwb-asset-layout > .iwb-canvas, .iwb-asset-layout > .iwb-right { background: var(--iwb-surface-2); border: 1px solid var(--iwb-line); border-radius: var(--iwb-radius-lg); }\r
    .iwb-side-head { padding: 14px 14px 10px; gap: 8px; }\r
    .iwb-side-head > div:first-child { min-width: 0; flex: 1; }\r
    .iwb-side-title, .iwb-section-title { font-size: var(--iwb-text-md); font-weight: 650; letter-spacing: -.01em; }\r
    .iwb-side-sub, .iwb-section-sub { color: var(--iwb-faint); font-size: var(--iwb-text-xs); margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }\r
    .iwb-section-head { padding: 0 0 12px; align-items: flex-start; }\r
    .iwb-side-tabs { background: var(--iwb-surface-2); border: 1px solid var(--iwb-line); border-radius: var(--iwb-radius-md); padding: 3px; margin: 0 12px 10px; gap: 2px; }\r
    .iwb-side-tab { height: 28px; border-radius: var(--iwb-radius-sm); color: var(--iwb-muted); font-size: var(--iwb-text-xs); }\r
    .iwb-side-tab:hover { background: transparent; color: var(--iwb-text); }\r
    .iwb-side-tab.active { color: var(--iwb-text); background: var(--iwb-surface); border-color: transparent; box-shadow: 0 1px 0 rgba(255,255,255,.04), 0 0 0 1px var(--iwb-line); }\r
    .iwb-search-row { padding: 0 12px 10px; }\r
    .iwb-chip-row { padding: 0 12px 10px; gap: 6px; }\r
    .iwb-side > .iwb-chip-row { flex-wrap: wrap; overflow: visible; }\r
    .iwb-side > .iwb-chip-row .iwb-chip { flex-shrink: 0; }\r
\r
    /* Shelf gallery */\r
    .iwb-shelf-list { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); align-content: start; gap: 10px 8px; padding: 2px 12px 14px; overflow-y: auto; min-height: 0; flex: 1; }\r
    .iwb-shelf-list > .iwb-empty, .iwb-shelf-list > .iwb-btn, .iwb-shelf-list > .iwb-chip-row, .iwb-shelf-list > .iwb-gal-license { grid-column: 1 / -1; }\r
    .iwb-asset-card { display: flex; flex-direction: column; align-items: stretch; gap: 6px; width: 100%; min-width: 0; padding: 0; border: 0; border-radius: 0; background: transparent; color: inherit; cursor: pointer; text-align: left; position: relative; transform: none; box-shadow: none; }\r
    .iwb-asset-card:hover, .iwb-asset-card:active { background: transparent; border-color: transparent; }\r
    .iwb-asset-thumb { width: 100%; height: auto; aspect-ratio: 1 / 1; border-radius: var(--iwb-radius-md); border: 1px solid var(--iwb-line); background: var(--iwb-surface-2); flex-shrink: 0; overflow: hidden; transition: transform .2s ease, border-color .2s ease; }\r
    .iwb-asset-card:hover .iwb-asset-thumb { border-color: var(--iwb-line-2); transform: translateY(-1px); }\r
    .iwb-asset-meta { min-width: 0; flex: 0 0 auto; padding: 0 2px; }\r
    .iwb-asset-name { font-size: var(--iwb-text-sm); font-weight: 500; color: var(--iwb-text); }\r
    .iwb-asset-tag { font-size: var(--iwb-text-2xs); color: var(--iwb-faint); margin-top: 2px; }\r
    .iwb-role-card .iwb-role-star { position: absolute; top: 6px; right: 6px; width: 24px; height: 24px; border-radius: 7px; background: rgba(9,9,11,.52); backdrop-filter: blur(8px); color: rgba(255,255,255,.8); opacity: 0; z-index: 2; }\r
    .iwb-role-card:hover .iwb-role-star, .iwb-role-card .iwb-role-star.on { opacity: 1; }\r
    .iwb-role-card .iwb-role-star:hover { background: rgba(9,9,11,.78); color: var(--iwb-warn); transform: none; }\r
    .iwb-role-card .iwb-role-star.on { color: var(--iwb-warn); }\r
    .iwb-role-card.active .iwb-asset-thumb { border-color: var(--iwb-accent); box-shadow: 0 0 0 2px var(--iwb-accent-soft); }\r
    .iwb-role-initial { width: 100%; height: 100%; display: flex; align-items: center; justify-content: center; font-size: 20px; font-weight: 600; color: var(--iwb-accent); background: var(--iwb-accent-soft); }\r
    .iwb-gal-license { font-size: var(--iwb-text-2xs); color: var(--iwb-faint); line-height: 1.5; }\r
\r
    /* Canvas + slots */\r
    .iwb-workspace > .iwb-canvas .iwb-canvas-inner { flex: 1; min-height: 0; overflow-y: auto; padding: 2px 2px 12px; }\r
    .iwb-workspace > .iwb-canvas .iwb-section-head { padding: 2px 0 12px; align-items: center; flex-wrap: wrap; gap: 8px; }\r
    .iwb-workspace > .iwb-canvas .iwb-section-title { font-size: 14px; }\r
    .iwb-workspace > .iwb-canvas .iwb-section-sub { display: inline; margin-left: 8px; }\r
    .iwb-target-hint { display: inline-flex; align-items: center; gap: 4px; background: var(--iwb-surface); border: 1px solid var(--iwb-line); border-radius: var(--iwb-radius-pill); padding: 6px 10px; font-size: var(--iwb-text-xs); color: var(--iwb-muted); }\r
    .iwb-target-hint b { color: var(--iwb-text); font-weight: 600; }\r
    .iwb-slot-grid { gap: 12px; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); }\r
    .iwb-slot { position: relative; padding: 14px; border-radius: var(--iwb-radius-xl); border: 1px solid var(--iwb-line); background: var(--iwb-glass); backdrop-filter: blur(18px); box-shadow: var(--iwb-shadow-sm); min-height: 128px; gap: 8px; transition: border-color .18s, background .18s, transform .18s, box-shadow .18s; }\r
    .iwb-slot:hover { border-color: var(--iwb-line-2); background: var(--iwb-surface); transform: translateY(-1px); box-shadow: var(--iwb-shadow-hover); }\r
    .iwb-slot.active { border-color: var(--iwb-accent); background: var(--iwb-surface); box-shadow: 0 0 0 3px var(--iwb-accent-soft), var(--iwb-shadow-hover); }\r
    .iwb-slot.compact { min-height: 0; padding: 12px 14px; background: var(--iwb-glass); }\r
    .iwb-slot.required { min-height: 180px; padding: 16px; }\r
    .iwb-slot-head { gap: 6px; }\r
    .iwb-slot-label { font-weight: 600; font-size: var(--iwb-text-md); }\r
    .iwb-slot-badge { font-size: var(--iwb-text-2xs); padding: 2px 7px; border-radius: var(--iwb-radius-pill); background: var(--iwb-surface-2); color: var(--iwb-muted); }\r
    .iwb-slot-badge.req { background: var(--iwb-accent-soft); color: var(--iwb-accent); }\r
    .iwb-slot-count { margin-left: auto; color: var(--iwb-faint); font-size: var(--iwb-text-xs); }\r
    .iwb-slot-hint { font-size: var(--iwb-text-xs); color: var(--iwb-faint); line-height: 1.5; }\r
    .iwb-slot-upload { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 7px; padding: 22px 12px; border: 1px dashed var(--iwb-line-2); border-radius: var(--iwb-radius-lg); background: var(--iwb-surface-2); color: var(--iwb-text); font-size: var(--iwb-text-md); font-weight: 550; text-align: center; transition: border-color .18s, background .18s, color .18s; }\r
    .iwb-slot-upload:hover { border-color: var(--iwb-accent); background: var(--iwb-accent-soft); color: var(--iwb-text); box-shadow: none; }\r
    .iwb-slot-upload-sub { font-size: var(--iwb-text-2xs); font-weight: 400; color: var(--iwb-faint); }\r
    .iwb-slot-empty { flex: 1; display: flex; flex-wrap: wrap; align-items: center; justify-content: center; gap: 4px; text-align: center; color: var(--iwb-faint); font-size: var(--iwb-text-xs); border: 1px dashed var(--iwb-line); border-radius: var(--iwb-radius-lg); background: var(--iwb-surface-2); padding: 10px 8px; }\r
    .iwb-slot-empty.compact-add { flex: 0 0 auto; min-height: 32px; padding: 5px 9px; border-radius: var(--iwb-radius-sm); border-color: var(--iwb-line); color: var(--iwb-muted); background: var(--iwb-surface-2); }\r
    .iwb-slot-empty.compact-add:hover { border-color: var(--iwb-accent); background: var(--iwb-accent-soft); color: var(--iwb-accent); }\r
    .iwb-ref-list { gap: 6px; }\r
    .iwb-ref-card { padding: 5px; border-radius: var(--iwb-radius-md); background: var(--iwb-surface-2); border: 1px solid var(--iwb-line); }\r
    .iwb-ref-card:hover { background: var(--iwb-surface-2); border-color: var(--iwb-line-2); }\r
    .iwb-ref-thumb { width: 40px; height: 40px; border-radius: var(--iwb-radius-sm); }\r
    .iwb-ref-name { font-size: var(--iwb-text-sm); }\r
    .iwb-ref-sub { font-size: var(--iwb-text-2xs); color: var(--iwb-faint); }\r
    .iwb-role-binding { border: 1px solid var(--iwb-line); border-radius: var(--iwb-radius-lg); background: var(--iwb-surface); padding: 10px; display: flex; flex-direction: column; gap: 8px; }\r
    .iwb-role-binding-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }\r
    .iwb-role-binding-title { display: flex; align-items: center; gap: 6px; min-width: 0; }\r
    .iwb-role-binding-name { font-size: var(--iwb-text-sm); font-weight: 600; color: var(--iwb-text); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }\r
    .iwb-role-binding-count { padding: 1px 6px; border: 1px solid var(--iwb-line); border-radius: var(--iwb-radius-pill); color: var(--iwb-faint); font-size: var(--iwb-text-2xs); white-space: nowrap; }\r
    .iwb-role-binding-role-tag { padding: 1px 6px; border: 1px solid var(--iwb-line); border-radius: var(--iwb-radius-pill); background: var(--iwb-surface-2); color: var(--iwb-muted); font-size: var(--iwb-text-2xs); line-height: 1.4; white-space: nowrap; }\r
    .iwb-role-binding-role-tag.main { background: var(--iwb-accent-soft); border-color: transparent; color: var(--iwb-accent); font-weight: 600; }\r
    .iwb-role-binding-actions { display: flex; align-items: center; gap: 4px; flex-shrink: 0; }\r
    .iwb-role-bind-action { height: 24px; padding: 0 7px; border: 1px solid transparent; border-radius: 7px; background: transparent; color: var(--iwb-faint); font-size: 10.5px; cursor: pointer; }\r
    .iwb-role-bind-action:hover { color: var(--iwb-text); background: var(--iwb-surface-2); }\r
    .iwb-role-bind-action.active { color: var(--iwb-accent); background: var(--iwb-accent-soft); }\r
    .iwb-role-binding-note { color: var(--iwb-faint); font-size: 10px; line-height: 1.4; }\r
    .iwb-role-binding-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(68px, 1fr)); gap: 7px; max-height: 210px; overflow-y: auto; padding-right: 2px; }\r
    .iwb-role-binding-tile { min-width: 0; padding: 0; border: 1px solid var(--iwb-line); border-radius: 9px; background: var(--iwb-surface-2); color: var(--iwb-text); text-align: center; cursor: pointer; overflow: hidden; opacity: .55; transition: opacity .15s, border-color .15s, box-shadow .15s; }\r
    .iwb-role-binding-tile:hover { opacity: .9; border-color: var(--iwb-line-2); }\r
    .iwb-role-binding-tile.active { opacity: 1; border-color: var(--iwb-accent); box-shadow: 0 0 0 1px var(--iwb-accent-soft); }\r
    .iwb-role-binding-tile.primary { border-color: var(--iwb-ok); }\r
    .iwb-role-binding-tile.primary.active { border-color: var(--iwb-ok); box-shadow: 0 0 0 1px rgba(74,222,128,.16); }\r
    .iwb-role-binding-tile.sheet .iwb-role-binding-kind { color: var(--iwb-warn); }\r
    .iwb-role-binding-thumb { position: relative; aspect-ratio: 1 / 1; background: var(--iwb-surface); overflow: hidden; }\r
    .iwb-role-binding-thumb .iwb-img { width: 100%; height: 100%; object-fit: cover; display: block; }\r
    .iwb-role-binding-check { position: absolute; top: 4px; right: 4px; width: 16px; height: 16px; border-radius: 50%; display: flex; align-items: center; justify-content: center; background: rgba(9,9,11,.62); color: transparent; border: 1px solid rgba(255,255,255,.35); backdrop-filter: blur(4px); }\r
    .iwb-role-binding-tile.active .iwb-role-binding-check { background: var(--iwb-accent); color: var(--iwb-bg); border-color: transparent; }\r
    .iwb-role-binding-primary { position: absolute; left: 4px; top: 4px; padding: 1px 4px; border-radius: 4px; background: rgba(9,9,11,.68); color: #fff; font-size: 9px; line-height: 1.35; backdrop-filter: blur(4px); }\r
    .iwb-role-binding-sheet { position: absolute; left: 4px; bottom: 4px; padding: 1px 4px; border-radius: 4px; background: rgba(9,9,11,.68); color: var(--iwb-warn); font-size: 9px; line-height: 1.35; backdrop-filter: blur(4px); }\r
    .iwb-role-binding-meta { padding: 5px 3px 4px; display: flex; flex-direction: column; gap: 1px; min-width: 0; }\r
    .iwb-role-binding-label { font-size: 10.5px; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }\r
    .iwb-role-binding-kind { font-size: 9px; color: var(--iwb-faint); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }\r
    .iwb-role-assoc { background: var(--iwb-accent-soft); border-color: transparent; border-radius: var(--iwb-radius-md); padding: 9px 10px; margin-bottom: 0; }\r
    .iwb-role-assoc-label { color: var(--iwb-accent); }\r
    .iwb-tips { margin-top: 14px; border: 1px solid var(--iwb-line); border-radius: 12px; background: var(--iwb-glass); backdrop-filter: blur(18px); }\r
    .iwb-tips-title { padding: 10px 12px; color: var(--iwb-muted); font-weight: 600; }\r
    .iwb-tips-grid { padding: 0 12px 12px; }\r
    .iwb-tip b { color: var(--iwb-text); }\r
    .iwb-slot-more { border: 1px solid var(--iwb-line); border-radius: 12px; background: var(--iwb-glass); backdrop-filter: blur(18px); }\r
\r
    /* Prompt composer */\r
    .iwb-workspace > .iwb-right { display: flex; flex-direction: column; }\r
    .iwb-workspace > .iwb-right .iwb-section-head { padding: 14px 16px 10px; align-items: center; }\r
    .iwb-workspace > .iwb-right .iwb-section-head .iwb-section-sub { background: var(--iwb-surface-2); border: 1px solid var(--iwb-line); border-radius: 99px; padding: 3px 8px; font-size: 10px; color: var(--iwb-muted); margin: 0; white-space: nowrap; }\r
    .iwb-prompt-form { padding: 6px 16px 14px; gap: 14px; }\r
    .iwb-field { gap: 7px; }\r
    .iwb-field-label { color: var(--iwb-muted); font-size: var(--iwb-text-xs); font-weight: 500; letter-spacing: .01em; }\r
    .iwb-field-hint { color: var(--iwb-faint); }\r
    .iwb-workspace > .iwb-right .iwb-textarea { height: 86px; min-height: 86px; padding: 10px 12px; border-radius: var(--iwb-radius-lg); line-height: 1.6; font-size: var(--iwb-text-md); }\r
    .iwb-prompt-field { gap: 6px; }\r
    .iwb-field-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }\r
    .iwb-assist-trigger { display: inline-flex; align-items: center; gap: 4px; height: 24px; padding: 0 8px; border: 1px solid var(--iwb-line); border-radius: var(--iwb-radius-sm); background: var(--iwb-surface-2); color: var(--iwb-muted); font-size: var(--iwb-text-xs); font-weight: 500; cursor: pointer; flex-shrink: 0; transition: background .16s, border-color .16s, color .16s; }\r
    .iwb-assist-trigger.has-text { color: var(--iwb-accent); border-color: var(--iwb-line-2); background: var(--iwb-accent-soft); }\r
    .iwb-assist-trigger:hover:not(:disabled) { color: var(--iwb-text); border-color: var(--iwb-line-2); }\r
    .iwb-assist-trigger.has-text:hover:not(:disabled) { color: var(--iwb-accent); }\r
    .iwb-assist-trigger:disabled { opacity: .42; cursor: not-allowed; }\r
    .iwb-assist-trigger svg { flex-shrink: 0; }\r
    .iwb-prompt-head-actions { display: flex; align-items: center; justify-content: flex-end; gap: 4px; flex-wrap: wrap; }\r
    .iwb-field-head .iwb-field-hint { max-width: 55%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; text-align: right; }\r
    .iwb-assist-goals { display: flex; flex-wrap: wrap; gap: 4px; flex-shrink: 0; }\r
    .iwb-assist-goal { height: 24px; padding: 0 8px; font-size: 10.5px; }\r
    .iwb-chat-panel { padding-bottom: 10px; gap: 8px; }\r
    .iwb-chat-chips { display: flex; flex-wrap: wrap; gap: 4px; flex-shrink: 0; }\r
    .iwb-chat-chip { height: 24px; padding: 0 8px; font-size: 10.5px; }\r
    .iwb-chat-messages { flex: 1; min-height: 0; overflow-y: auto; display: flex; flex-direction: column; gap: 8px; padding: 2px 2px 4px; }\r
    .iwb-chat-msg { max-width: 94%; display: flex; flex-direction: column; gap: 3px; padding: 8px 9px; border-radius: 10px; border: 1px solid var(--iwb-line); background: var(--iwb-surface-2); }\r
    .iwb-chat-msg.user { align-self: flex-end; background: var(--iwb-accent-soft); border-color: transparent; }\r
    .iwb-chat-msg.assistant { align-self: flex-start; }\r
    .iwb-chat-role { font-size: var(--iwb-text-2xs); color: var(--iwb-faint); font-weight: 600; }\r
    .iwb-chat-msg.user .iwb-chat-role { color: var(--iwb-accent); }\r
    .iwb-chat-content { font-size: var(--iwb-text-sm); line-height: 1.6; white-space: pre-wrap; word-break: break-word; color: var(--iwb-text); }\r
    .iwb-chat-msg-actions { display: flex; gap: 4px; margin-top: 2px; }\r
    .iwb-chat-empty { margin: auto; padding: 18px 12px; }\r
    .iwb-chat-empty svg { color: var(--iwb-accent); }\r
    .iwb-chat-empty > div:last-child { color: var(--iwb-faint); font-size: var(--iwb-text-xs); line-height: 1.5; max-width: 240px; }\r
    .iwb-chat-thinking { display: flex; align-items: center; gap: 6px; font-size: var(--iwb-text-xs); color: var(--iwb-muted); flex-shrink: 0; }\r
    .iwb-chat-error { flex: 0 0 auto; padding: 6px 8px; border: 1px solid var(--iwb-line); border-radius: 8px; }\r
    .iwb-chat-compose { display: flex; gap: 6px; align-items: flex-end; flex-shrink: 0; }\r
    .iwb-chat-input { flex: 1; min-height: 44px; max-height: 110px; resize: vertical; font-size: var(--iwb-text-sm); padding: 8px 9px; }\r
    .iwb-chat-send { height: 32px; padding: 0 12px; flex-shrink: 0; }\r
    .iwb-assist-panel { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 9px; padding: 8px 16px 14px; overflow: hidden; }\r
    .iwb-assist-head { display: flex; align-items: center; gap: 6px; min-width: 0; flex-shrink: 0; }\r
    .iwb-assist-title { display: inline-flex; align-items: center; gap: 5px; font-size: var(--iwb-text-xs); font-weight: 600; color: var(--iwb-text); white-space: nowrap; }\r
    .iwb-assist-title svg { color: var(--iwb-accent); flex-shrink: 0; }\r
    .iwb-assist-model { margin-left: auto; min-width: 0; max-width: 150px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--iwb-faint); font-size: var(--iwb-text-2xs); }\r
    .iwb-assist-close { color: var(--iwb-faint); }\r
    .iwb-assist-loading { flex: 1; display: flex; align-items: center; justify-content: center; gap: 8px; color: var(--iwb-muted); font-size: var(--iwb-text-sm); }\r
    .iwb-assist-body { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: 8px; }\r
    .iwb-assist-prompt { flex: 1; min-height: 0; overflow-y: auto; padding: 10px 11px; border: 1px solid var(--iwb-line); border-radius: var(--iwb-radius-md); background: var(--iwb-surface-2); color: var(--iwb-text); font-size: var(--iwb-text-md); line-height: 1.65; white-space: pre-wrap; word-break: break-word; }\r
    .iwb-assist-notes { flex-shrink: 0; color: var(--iwb-faint); font-size: var(--iwb-text-xs); line-height: 1.5; }\r
    .iwb-assist-error { flex: 1; min-height: 0; overflow-y: auto; color: var(--iwb-bad); font-size: 12px; line-height: 1.6; }\r
    .iwb-assist-actions { flex-shrink: 0; display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }\r
    .iwb-assist-actions .iwb-btn.tiny { flex: 1; min-width: 0; white-space: nowrap; padding: 0 6px; }\r
    .iwb-req-details { border: 1px solid var(--iwb-line); border-radius: var(--iwb-radius-md); background: var(--iwb-surface-2); }\r
    .iwb-req-summary { list-style: none; cursor: pointer; display: flex; align-items: center; gap: 8px; padding: 8px 10px; font-size: var(--iwb-text-xs); user-select: none; }\r
    .iwb-req-summary::-webkit-details-marker { display: none; }\r
    .iwb-req-summary::before { content: '\u25B8'; color: var(--iwb-faint); font-size: 9px; transition: transform .15s; flex-shrink: 0; }\r
    .iwb-req-details[open] > .iwb-req-summary::before { transform: rotate(90deg); }\r
    .iwb-req-label { color: var(--iwb-muted); font-weight: 500; flex-shrink: 0; }\r
    .iwb-req-value { flex: 1; min-width: 0; color: var(--iwb-faint); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }\r
    .iwb-req-body { padding: 0 8px 8px; display: flex; flex-direction: column; gap: 6px; }\r
    .iwb-req-row { display: flex; align-items: center; justify-content: space-between; gap: 8px; }\r
    .iwb-req-row .iwb-foot-hint { font-size: 10px; }\r
    .iwb-link-btn { border: 0; background: transparent; color: var(--iwb-accent); font-size: 11px; padding: 0; cursor: pointer; flex-shrink: 0; }\r
    .iwb-link-btn:hover:not(:disabled) { text-decoration: underline; text-underline-offset: 2px; }\r
    .iwb-link-btn:disabled { opacity: .35; cursor: default; }\r
    .iwb-workspace > .iwb-right .iwb-textarea.iwb-req-textarea { height: 58px; min-height: 58px; padding: 8px 10px; border-radius: var(--iwb-radius-sm); font-size: var(--iwb-text-sm); line-height: 1.5; background: var(--iwb-surface); }\r
    .iwb-prompt-form { gap: 14px; }\r
    .iwb-prompt-section { display: flex; flex-direction: column; gap: 12px; min-width: 0; }\r
    .iwb-prompt-settings { padding-top: 12px; border-top: 1px solid var(--iwb-line); }\r
    .iwb-prompt-section-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; min-width: 0; }\r
    .iwb-prompt-section-title { font-size: var(--iwb-text-xs); font-weight: 600; color: var(--iwb-muted); letter-spacing: .02em; white-space: nowrap; }\r
    .iwb-prompt-section-hint { font-size: var(--iwb-text-2xs); color: var(--iwb-faint); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }\r
    .iwb-gen-options { background: var(--iwb-surface-2); border: 1px solid var(--iwb-line); border-radius: var(--iwb-radius-lg); padding: 10px; gap: 10px; }\r
    .iwb-seg { background: var(--iwb-surface); border-color: transparent; border-radius: var(--iwb-radius-sm); padding: 2px; gap: 2px; }\r
    .iwb-seg-btn { height: 26px; border-radius: var(--iwb-radius-xs); color: var(--iwb-muted); }\r
    .iwb-seg-btn:hover { background: transparent; color: var(--iwb-text); }\r
    .iwb-seg-btn.active { background: var(--iwb-accent-soft); color: var(--iwb-accent); box-shadow: none; }\r
    .iwb-edit-kind { background: var(--iwb-surface-2); border-color: var(--iwb-line); border-radius: var(--iwb-radius-md); }\r
    .iwb-edit-kind-btn { border-radius: var(--iwb-radius-sm); }\r
    .iwb-edit-kind-btn.active { background: var(--iwb-surface); color: var(--iwb-text); box-shadow: 0 1px 0 rgba(255,255,255,.04), 0 0 0 1px var(--iwb-line); }\r
    .iwb-aspect-grid { gap: 6px; }\r
    .iwb-aspect-btn { background: var(--iwb-surface-2); border: 1px solid var(--iwb-line); border-radius: var(--iwb-radius-md); padding: 8px 2px; }\r
    .iwb-aspect-btn:hover { background: var(--iwb-surface-2); border-color: var(--iwb-line-2); color: var(--iwb-text); transform: none; }\r
    .iwb-aspect-btn.active { background: var(--iwb-accent-soft); border-color: var(--iwb-accent); color: var(--iwb-accent); box-shadow: none; }\r
    .iwb-toggle { background: var(--iwb-surface-2); border-color: var(--iwb-line); border-radius: var(--iwb-radius-md); }\r
    .iwb-toggle:hover { background: var(--iwb-surface-2); border-color: var(--iwb-line-2); color: var(--iwb-text); }\r
    .iwb-toggle.active { background: var(--iwb-accent-soft); border-color: var(--iwb-accent); color: var(--iwb-accent); }\r
    .iwb-toggle.active .iwb-toggle-dot { background: var(--iwb-accent); border-color: var(--iwb-accent); }\r
    .iwb-templates, .iwb-simple-advanced, .iwb-preview-box { background: var(--iwb-surface-2); border: 1px solid var(--iwb-line); border-radius: var(--iwb-radius-md); }\r
    .iwb-template-row { background: var(--iwb-surface); border-color: var(--iwb-line); border-radius: var(--iwb-radius-sm); }\r
    .iwb-prompt-pre { background: var(--iwb-surface); border-radius: var(--iwb-radius-sm); }\r
    .iwb-validation { color: var(--iwb-bad); background: transparent; border-color: var(--iwb-bad); border-radius: 9px; }\r
    .iwb-note { color: var(--iwb-warn); }\r
    .iwb-workspace > .iwb-right .iwb-prompt-footer { padding: 12px 16px 14px; background: var(--iwb-glass); border-top: 1px solid var(--iwb-line); box-shadow: none; gap: 8px; }\r
    .iwb-workspace > .iwb-right .iwb-gen-actions { display: flex; flex-wrap: nowrap; align-items: center; gap: 8px; }\r
    .iwb-workspace > .iwb-right .iwb-gen-actions > .iwb-btn:not(.big) { height: 44px; padding: 0 12px; border-radius: var(--iwb-radius-lg); border: 1px solid var(--iwb-line); background: var(--iwb-surface-2); color: var(--iwb-text); font-size: var(--iwb-text-sm); flex-shrink: 0; }\r
    .iwb-workspace > .iwb-right .iwb-gen-actions > .iwb-btn:not(.big):hover:not(:disabled) { background: var(--iwb-surface); border-color: var(--iwb-line-2); }\r
    .iwb-workspace > .iwb-right .iwb-gen-actions > .iwb-btn.primary.big { flex: 1; height: 44px; border-radius: var(--iwb-radius-lg); border: 0; background: var(--iwb-cta-bg); color: var(--iwb-cta-fg); font-size: var(--iwb-text-md); font-weight: 650; letter-spacing: -.01em; }\r
    .iwb-workspace > .iwb-right .iwb-gen-actions > .iwb-btn.primary.big:hover:not(:disabled) { background: var(--iwb-cta-bg); color: var(--iwb-cta-fg); filter: brightness(1.06); }\r
    .iwb-workspace > .iwb-right .iwb-gen-actions > .iwb-btn.danger { color: var(--iwb-bad); border-color: var(--iwb-line); background: transparent; }\r
    .iwb-job-line { color: var(--iwb-muted); font-size: 11px; }\r
    .iwb-foot-hint { color: var(--iwb-faint); }\r
\r
    /* Results feed */\r
    .iwb-results { flex-shrink: 0; display: flex; flex-direction: column; margin: 0 20px 12px; border: 1px solid var(--iwb-line); border-radius: var(--iwb-radius-xl); background: var(--iwb-surface); box-shadow: none; overflow: hidden; }\r
    .iwb-results-bar { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 8px 14px; flex-shrink: 0; }\r
    .iwb-results-title { gap: 8px; min-width: 0; flex-shrink: 0; }\r
    .iwb-results-title .iwb-section-sub { margin: 0; white-space: nowrap; }\r
    .iwb-history-tools { display: flex; align-items: center; justify-content: flex-end; gap: 6px; padding: 0; flex: 1; min-width: 0; }\r
    .iwb-history-tools .iwb-history-search { flex: 1; max-width: 230px; }\r
    .iwb-history-tools .iwb-search-box .iwb-search-input { height: 30px; }\r
    .iwb-history-tools .iwb-chip { height: 30px; padding: 0 10px; display: inline-flex; align-items: center; gap: 5px; }\r
    .iwb-history-tools .iwb-hico { display: inline-flex; }\r
    .iwb-results-refresh { height: 30px; display: inline-flex; align-items: center; gap: 5px; }\r
    .iwb-history-row { display: flex; flex-shrink: 0; align-items: flex-start; padding: 0 14px 10px; gap: 10px; min-height: 0; overflow-x: auto; overflow-y: hidden; scrollbar-width: thin; scrollbar-color: var(--iwb-line) transparent; }\r
    .iwb-history-row::-webkit-scrollbar { height: 5px; }\r
    .iwb-history-row::-webkit-scrollbar-thumb { background: var(--iwb-line); border: 0; border-radius: 99px; }\r
    .iwb-live-row { padding: 0 14px 10px; gap: 10px; }\r
    .iwb-live-card { width: 150px; border-radius: var(--iwb-radius-md); background: var(--iwb-surface-2); border-color: var(--iwb-line); overflow: hidden; }\r
    .iwb-live-card .iwb-img, .iwb-live-ph { height: 96px; }\r
    .iwb-result-card { width: 312px; height: 112px; flex-shrink: 0; flex-direction: row; border-radius: var(--iwb-radius-lg); background: var(--iwb-surface-2); border: 1px solid var(--iwb-line); box-shadow: none; overflow: visible; transition: border-color .18s; }\r
    .iwb-result-card:hover { transform: none; border-color: var(--iwb-line-2); box-shadow: none; }\r
    .iwb-result-card.favorite { border-color: var(--iwb-warn); }\r
    .iwb-result-card.compare-selected { border-color: var(--iwb-accent-2); box-shadow: 0 0 0 1px var(--iwb-accent-2); }\r
    .iwb-result-media { width: 112px; height: 112px; flex-shrink: 0; background: var(--iwb-media-bg); border-radius: var(--iwb-radius-lg) 0 0 var(--iwb-radius-lg); overflow: hidden; }\r
    .iwb-result-card:hover .iwb-result-media .iwb-img { transform: scale(1.025); }\r
    .iwb-result-body { position: relative; flex: 1; min-width: 0; padding: 8px 9px 8px 10px; gap: 3px; justify-content: center; }\r
    .iwb-result-top { align-items: center; }\r
    .iwb-result-prompt { font-size: var(--iwb-text-sm); font-weight: 500; }\r
    .iwb-result-meta { font-size: var(--iwb-text-2xs); color: var(--iwb-faint); }\r
    .iwb-result-usage { display: none; }\r
    .iwb-result-fav { width: 22px; height: 22px; line-height: 20px; }\r
    .iwb-result-fav:hover { background: var(--iwb-surface); }\r
    .iwb-result-actions { display: flex; align-items: center; gap: 4px; margin-top: 1px; flex-wrap: nowrap; }\r
    .iwb-result-actions .iwb-btn { height: 23px; padding: 0 6px; border-radius: var(--iwb-radius-xs); font-size: var(--iwb-text-2xs); background: transparent; border-color: transparent; color: var(--iwb-muted); }\r
    .iwb-result-actions .iwb-btn:hover:not(:disabled) { background: var(--iwb-surface); border-color: transparent; color: var(--iwb-text); }\r
    .iwb-result-actions .iwb-btn.primary { background: var(--iwb-cta-bg); color: var(--iwb-cta-fg); }\r
    .iwb-result-actions .iwb-btn.primary:hover:not(:disabled) { background: var(--iwb-cta-bg); color: var(--iwb-cta-fg); filter: brightness(1.06); }\r
    .iwb-result-actions .iwb-btn.danger { color: var(--iwb-bad); }\r
    .iwb-result-more { margin-top: 0; }\r
    .iwb-result-more-summary { color: var(--iwb-faint); font-size: var(--iwb-text-2xs); padding: 1px 2px; }\r
    .iwb-result-more-summary:hover { color: var(--iwb-text); }\r
    .iwb-result-more-menu { position: absolute; inset: 0 0 24px 0; z-index: 30; display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); align-content: start; gap: 1px; margin: 0; padding: 2px; background: var(--iwb-surface); border: 0; border-bottom: 1px solid var(--iwb-line); border-radius: 0; box-shadow: none; overflow-y: auto; scrollbar-width: thin; }\r
    .iwb-result-more-menu .iwb-btn { height: 19px; min-width: 0; padding: 0 3px; overflow: hidden; text-overflow: ellipsis; font-size: var(--iwb-text-2xs); background: transparent; border-color: transparent; color: var(--iwb-muted); border-radius: var(--iwb-radius-xs); }\r
    .iwb-result-more-menu .iwb-btn:hover:not(:disabled) { background: var(--iwb-surface-2); color: var(--iwb-text); }\r
    .iwb-result-more-menu .iwb-btn.danger { color: var(--iwb-bad); }\r
    .iwb-history-more { padding: 0 14px 10px; }\r
\r
    /* Asset library */\r
    .iwb-lib-side-actions { padding: 0 12px 10px; gap: 6px; }\r
    .iwb-lib-side-actions .iwb-btn { flex: 1; }\r
    .iwb-lib-nav { padding: 0 8px 14px; gap: 12px; }\r
    .iwb-lib-nav-title { padding: 0 8px 4px; color: var(--iwb-faint); font-weight: 600; font-size: var(--iwb-text-2xs); letter-spacing: .08em; text-transform: uppercase; }\r
    .iwb-lib-nav-item { height: 32px; padding: 0 10px; border-radius: var(--iwb-radius-sm); color: var(--iwb-muted); }\r
    .iwb-lib-nav-item:hover { background: var(--iwb-surface-2); color: var(--iwb-text); }\r
    .iwb-lib-nav-item.active { background: var(--iwb-surface-2); border-color: transparent; color: var(--iwb-text); box-shadow: inset 2px 0 0 var(--iwb-accent); }\r
    .iwb-lib-nav-item.active::before { display: none; }\r
    .iwb-lib-count { background: transparent; padding: 0; min-width: 0; color: var(--iwb-faint); }\r
    .iwb-lib-nav-item.active .iwb-lib-count { color: var(--iwb-accent); background: transparent; }\r
    .iwb-lib-tag-list { gap: 5px; }\r
    .iwb-lib-main { display: flex; flex-direction: column; min-width: 0; min-height: 0; overflow: hidden; }\r
    .iwb-lib-toolbar { flex-shrink: 0; flex-wrap: nowrap; background: var(--iwb-surface); border: 1px solid var(--iwb-line); border-radius: var(--iwb-radius-lg); padding: 8px 10px; margin: 0 0 12px; gap: 6px; }\r
    .iwb-lib-toolbar .iwb-search-box .iwb-search-input { height: 32px; }\r
    .iwb-lib-toolbar .iwb-input.small { height: 32px; padding: 0 9px; }\r
    .iwb-lib-toolbar .iwb-btn { height: 32px; }\r
    .iwb-lib-toolbar .iwb-search-box { flex: 1 1 110px; min-width: 90px; }\r
    .iwb-lib-toolbar > * { flex-shrink: 0; }\r
    .iwb-lib-toolbar .iwb-search-box { flex-shrink: 1; }\r
    .iwb-lib-toolbar .iwb-lib-sort { max-width: 92px; }\r
    .iwb-lib-count-text { display: none; }\r
    .iwb-history-row { scrollbar-width: thin; scrollbar-color: var(--iwb-line-2) transparent; }\r
    .iwb-lib-batchbar { background: var(--iwb-accent-soft); border: 1px solid var(--iwb-line); border-radius: var(--iwb-radius-lg); margin-bottom: 12px; padding: 8px 10px; box-shadow: none; }\r
    .iwb-lib-batch-count { background: transparent; color: var(--iwb-accent); padding: 0; }\r
    .iwb-library-content { flex: 1; min-height: 0; overflow-y: auto; padding: 0 2px 2px 0; background: transparent; }\r
    .iwb-library-grid { gap: 12px; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); }\r
    .iwb-lib-card { position: relative; display: block; aspect-ratio: 4 / 5; border-radius: var(--iwb-radius-lg); background: var(--iwb-surface-2); border: 1px solid var(--iwb-line); box-shadow: none; overflow: hidden; transition: border-color .18s, box-shadow .18s; }\r
    .iwb-lib-card:hover { background: var(--iwb-surface-2); border-color: var(--iwb-line-2); transform: none; box-shadow: var(--iwb-shadow-sm); }\r
    .iwb-lib-card.active { border-color: var(--iwb-accent); box-shadow: 0 0 0 2px var(--iwb-accent-soft); }\r
    .iwb-lib-card.checked { border-color: var(--iwb-accent); box-shadow: 0 0 0 2px var(--iwb-accent-soft); }\r
    .iwb-lib-cover { position: absolute; inset: 0; width: 100%; height: 100%; aspect-ratio: auto; background: var(--iwb-surface-2); }\r
    .iwb-lib-cover .iwb-img { width: 100%; height: 100%; object-fit: cover; display: block; transition: transform .35s ease; }\r
    .iwb-lib-card:hover .iwb-lib-cover .iwb-img { transform: scale(1.035); }\r
    .iwb-lib-img-count { position: absolute; right: 8px; top: 8px; font-size: var(--iwb-text-2xs); background: rgba(9,9,11,.64); border: 1px solid rgba(255,255,255,.16); color: #fff; padding: 2px 7px; border-radius: var(--iwb-radius-pill); backdrop-filter: blur(8px); }\r
    .iwb-lib-check { position: absolute; top: 8px; left: 8px; width: 16px; height: 16px; border: 1.5px solid rgba(255,255,255,.85); background-color: rgba(9,9,11,.32); opacity: 0; z-index: 2; }\r
    .iwb-lib-card:hover .iwb-lib-check, .iwb-lib-card.checked .iwb-lib-check { opacity: 1; }\r
    .iwb-lib-check:hover { border-color: #fff; }\r
    .iwb-lib-check:checked { border-color: transparent; background-color: var(--iwb-accent); box-shadow: none; }\r
    .iwb-lib-fav { position: absolute; top: 8px; right: 8px; z-index: 2; width: 26px; height: 26px; background: rgba(9,9,11,.5); border: 1px solid rgba(255,255,255,.14); color: rgba(255,255,255,.86); backdrop-filter: blur(8px); opacity: 0; transition: opacity .16s, background .16s; }\r
    .iwb-lib-card:hover .iwb-lib-fav, .iwb-lib-fav.on { opacity: 1; }\r
    .iwb-lib-fav:hover { background: rgba(9,9,11,.78); border-color: rgba(255,255,255,.28); color: #fff; transform: none; }\r
    .iwb-lib-fav.on { color: var(--iwb-warn); background: rgba(9,9,11,.68); border-color: rgba(251,191,36,.4); }\r
    .iwb-lib-fav-on { color: var(--iwb-warn); border-color: transparent; background: var(--iwb-accent-soft); }\r
    .iwb-lib-card-meta { position: absolute; left: 0; right: 0; bottom: 0; padding: 34px 11px 10px; display: flex; flex-direction: column; gap: 4px; min-width: 0; background: var(--iwb-card-overlay); color: #fff; pointer-events: none; }\r
    .iwb-lib-card-name { color: #fff; font-size: var(--iwb-text-sm); font-weight: 600; text-shadow: 0 1px 2px rgba(0,0,0,.4); }\r
    .iwb-lib-card-tags { display: flex; gap: 4px; flex-wrap: wrap; align-items: center; overflow: hidden; max-height: 20px; }\r
    .iwb-lib-card-tags .iwb-pill { background: rgba(255,255,255,.16); border-color: rgba(255,255,255,.18); color: rgba(255,255,255,.92); font-size: var(--iwb-text-2xs); padding: 2px 6px; backdrop-filter: blur(6px); }\r
    .iwb-lib-card-tag { font-size: var(--iwb-text-2xs); color: rgba(255,255,255,.64); }\r
    .iwb-lib-detail { display: flex; flex-direction: column; min-width: 0; min-height: 0; }\r
    .iwb-lib-detail-head { padding: 14px 14px 10px; }\r
    .iwb-lib-detail-body { padding: 12px 14px 14px; gap: 12px; }\r
    .iwb-lib-detail-img { background: var(--iwb-surface-2); border-color: var(--iwb-line); border-radius: var(--iwb-radius-lg); }\r
    .iwb-lib-detail-img:hover { border-color: var(--iwb-line-2); box-shadow: none; }\r
    .iwb-lib-thumb { width: 54px; height: 70px; background: var(--iwb-surface-2); border-radius: var(--iwb-radius-sm); }\r
    .iwb-lib-thumb:hover { border-color: var(--iwb-line-2); transform: none; }\r
    .iwb-lib-thumb.active { border-color: var(--iwb-accent); box-shadow: 0 0 0 1px var(--iwb-accent); }\r
    .iwb-lib-desc, .iwb-lib-piece, .iwb-lib-dropzone { background: var(--iwb-surface-2); border-color: var(--iwb-line); }\r
    .iwb-lib-dropzone { border-color: var(--iwb-line-2); }\r
    .iwb-lib-dropzone:hover, .iwb-lib-dropzone.over { background: var(--iwb-accent-soft); border-color: var(--iwb-accent); color: var(--iwb-accent); }\r
    .iwb-lib-detail-foot { padding: 12px 14px 14px; background: var(--iwb-surface); border-top: 1px solid var(--iwb-line); }\r
    .iwb-lib-more { padding-top: 12px; }\r
\r
    /* Role library */\r
    .iwb-role-panel { flex: 1; min-height: 0; display: flex; flex-direction: column; }\r
    .iwb-role-panel-head { background: transparent; padding: 16px 20px 12px; border-bottom: 1px solid var(--iwb-line); align-items: center; }\r
    .iwb-role-panel-title { font-size: var(--iwb-text-xl); font-weight: 650; letter-spacing: -.02em; }\r
    .iwb-role-panel-sub { color: var(--iwb-faint); font-size: var(--iwb-text-xs); margin-top: 3px; }\r
    .iwb-role-panel-body { padding: 16px 20px; gap: 16px; }\r
    .iwb-role-identity { display: flex; gap: 16px; align-items: center; padding: 14px; border: 1px solid var(--iwb-line); border-radius: var(--iwb-radius-xl); background: var(--iwb-surface-2); }\r
    .iwb-role-avatar { width: 108px; height: 108px; border-radius: var(--iwb-radius-lg); overflow: hidden; border: 1px solid var(--iwb-line); background: var(--iwb-surface); flex-shrink: 0; }\r
    .iwb-role-avatar .iwb-img { width: 100%; height: 100%; object-fit: cover; display: block; }\r
    .iwb-role-avatar .iwb-role-initial.big { width: 100%; height: 100%; font-size: 34px; }\r
    .iwb-role-stats { color: var(--iwb-faint); font-size: var(--iwb-text-xs); margin-top: 6px; }\r
    .iwb-role-section .iwb-section-head { padding: 0 0 8px; }\r
    .iwb-role-advanced { background: var(--iwb-surface-2); border: 1px solid var(--iwb-line); border-radius: var(--iwb-radius-lg); }\r
    .iwb-role-advanced-summary { color: var(--iwb-muted); font-size: var(--iwb-text-sm); font-weight: 500; }\r
    .iwb-role-assist { display: flex; flex-direction: column; gap: 7px; padding: 10px; border: 1px solid var(--iwb-line); border-radius: var(--iwb-radius-md); background: var(--iwb-surface); }\r
    .iwb-role-assist-actions { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }\r
    .iwb-role-assist-hint { color: var(--iwb-faint); font-size: var(--iwb-text-xs); line-height: 1.5; }\r
    .iwb-role-assist-hint.ok { color: var(--iwb-ok); }\r
    .iwb-role-details-body { display: flex; flex-direction: column; gap: 11px; }\r
    .iwb-role-lock-grid { display: flex; flex-wrap: wrap; gap: 6px; }\r
    .iwb-role-lock-chip { display: inline-flex; align-items: center; gap: 4px; height: 28px; padding: 0 9px; border: 1px solid var(--iwb-line); border-radius: var(--iwb-radius-pill); background: transparent; color: var(--iwb-muted); font-size: var(--iwb-text-xs); cursor: pointer; transition: background .15s, border-color .15s, color .15s; }\r
    .iwb-role-lock-chip:hover { border-color: var(--iwb-line-2); color: var(--iwb-text); }\r
    .iwb-role-lock-chip.on { border-color: var(--iwb-accent); background: var(--iwb-accent-soft); color: var(--iwb-text); }\r
    .iwb-role-anchor-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 9px; }\r
    .iwb-role-anchor-grid .iwb-field { min-width: 0; gap: 5px; }\r
    .iwb-role-anchor-grid .iwb-input { height: 34px; font-size: 12px; }\r
    .iwb-role-legacy { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; padding: 8px 9px; border: 1px solid var(--iwb-line); border-radius: var(--iwb-radius-sm); background: var(--iwb-surface); color: var(--iwb-faint); font-size: var(--iwb-text-xs); line-height: 1.5; }\r
    .iwb-role-legacy > span { flex: 1 1 220px; }\r
    .iwb-role-preview-body { gap: 8px; }\r
    .iwb-role-preview-meta { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: var(--iwb-text-xs); color: var(--iwb-muted); }\r
    .iwb-role-preview-text { margin: 0; padding: 9px 10px; max-height: 150px; overflow: auto; border: 1px solid var(--iwb-line); border-radius: var(--iwb-radius-sm); background: var(--iwb-surface); color: var(--iwb-text); font-size: var(--iwb-text-xs); line-height: 1.6; white-space: pre-wrap; word-break: break-word; font-family: inherit; }\r
    .iwb-role-preview-warn { display: flex; flex-direction: column; gap: 3px; color: var(--iwb-warn); font-size: var(--iwb-text-xs); line-height: 1.5; }\r
    .iwb-consistency-ai { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; margin-top: 5px; }\r
    .iwb-ref-grid { gap: 8px; grid-template-columns: repeat(auto-fill, minmax(104px, 1fr)); }\r
    .iwb-role-ref, .iwb-consistency-card { background: var(--iwb-surface-2); border-color: var(--iwb-line); border-radius: var(--iwb-radius-lg); overflow: hidden; }\r
    .iwb-role-ref.primary { border-color: var(--iwb-accent); box-shadow: 0 0 0 1px var(--iwb-accent-soft); }\r
    .iwb-role-ref-img { background: var(--iwb-surface); }\r
    .iwb-role-ref-meta { padding: 8px; gap: 6px; }\r
    .iwb-role-extra-textarea { min-height: 54px; padding: 8px 10px; font-size: 12px; line-height: 1.5; }\r
    .iwb-role-prompt-view { border: 1px solid var(--iwb-line); border-radius: var(--iwb-radius-md); background: var(--iwb-surface-2); padding: 9px 10px; }\r
    .iwb-role-prompt-view > summary { cursor: pointer; font-size: var(--iwb-text-xs); font-weight: 500; color: var(--iwb-muted); user-select: none; }\r
    .iwb-role-prompt-view > summary:hover { color: var(--iwb-text); }\r
    .iwb-role-prompt-list { display: flex; flex-direction: column; gap: 8px; margin-top: 9px; max-height: 260px; overflow-y: auto; }\r
    .iwb-role-prompt-item { padding: 8px; border-radius: var(--iwb-radius-sm); background: var(--iwb-surface); border: 1px solid var(--iwb-line); }\r
    .iwb-role-prompt-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: var(--iwb-text-xs); margin-bottom: 4px; }\r
    .iwb-role-prompt-head b { font-weight: 600; color: var(--iwb-text); }\r
    .iwb-role-prompt-head span { color: var(--iwb-faint); font-size: var(--iwb-text-2xs); }\r
    .iwb-role-prompt-item p { margin: 0; font-size: var(--iwb-text-xs); line-height: 1.55; color: var(--iwb-muted); white-space: pre-wrap; word-break: break-word; }\r
    .iwb-role-gen-actions { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }\r
    .iwb-role-gen-actions .iwb-btn { height: 38px; border-radius: var(--iwb-radius-md); background: var(--iwb-surface-2); border-color: var(--iwb-line); }\r
    .iwb-role-gen-actions .iwb-btn:hover:not(:disabled) { background: var(--iwb-surface); border-color: var(--iwb-line-2); }\r
    .iwb-role-side-foot { border-top: 1px solid var(--iwb-line); padding: 10px 14px; }\r
    .iwb-role-layout .iwb-prompt-footer { padding: 12px 20px 14px; background: var(--iwb-surface); border-top: 1px solid var(--iwb-line); }\r
    .iwb-role-layout .iwb-gen-actions { flex-wrap: nowrap; gap: 8px; }\r
    .iwb-role-layout .iwb-gen-actions > .iwb-btn:not(.big) { height: 44px; border-radius: 12px; }\r
    .iwb-role-layout .iwb-gen-actions > .iwb-btn.primary.big { flex: 1; height: 44px; border-radius: 12px; font-size: 13px; font-weight: 650; }\r
    .iwb-version-tag { color: var(--iwb-accent); background: var(--iwb-accent-soft); }\r
    .iwb-role-assoc-hint { color: var(--iwb-muted); }\r
\r
    /* Role creation layout */\r
    .iwb-role-panel { container-type: inline-size; }\r
    .iwb-role-panel-head.iwb-role-create-head,\r
    .iwb-role-layout .iwb-prompt-footer.iwb-role-create-footer {\r
      padding-left: max(24px, calc((100% - 1040px) / 2));\r
      padding-right: max(24px, calc((100% - 1040px) / 2));\r
    }\r
    .iwb-role-create-body { padding: 20px 24px 24px; }\r
    .iwb-role-create { width: 100%; max-width: 1040px; margin: 0 auto; display: flex; flex-direction: column; gap: 16px; }\r
    .iwb-role-create-grid { display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(300px, .85fr); gap: 16px; align-items: start; }\r
    .iwb-role-create-side { display: flex; flex-direction: column; gap: 16px; min-width: 0; }\r
    .iwb-role-create-card { min-width: 0; padding: 16px; display: flex; flex-direction: column; gap: 14px; border: 1px solid var(--iwb-line); border-radius: var(--iwb-radius-xl); background: var(--iwb-surface-2); }\r
    .iwb-role-create-card-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; }\r
    .iwb-role-create-card-head > div:first-child { min-width: 0; flex: 1; }\r
    .iwb-role-create-card-head > .iwb-btn { flex-shrink: 0; }\r
    .iwb-role-create-card-title { font-size: var(--iwb-text-md); font-weight: 650; color: var(--iwb-text); letter-spacing: -.01em; }\r
    .iwb-role-create-card-sub { margin-top: 3px; color: var(--iwb-faint); font-size: var(--iwb-text-xs); line-height: 1.5; }\r
    .iwb-role-create .iwb-field { gap: 7px; }\r
    .iwb-role-create .iwb-role-create-appearance { min-height: 132px; line-height: 1.6; resize: vertical; }\r
    .iwb-role-create .iwb-role-extra-textarea { min-height: 62px; }\r
    .iwb-role-create .iwb-draft-ref-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }\r
    .iwb-role-draft-ref { display: flex; flex-direction: column; background: var(--iwb-surface); }\r
    .iwb-role-draft-ref-img { position: relative; height: 104px; background: var(--iwb-surface-2); }\r
    .iwb-role-draft-ref-img img { width: 100%; height: 100%; object-fit: cover; display: block; }\r
    .iwb-role-draft-ref-badge { position: absolute; top: 6px; left: 6px; background: rgba(9,9,11,.72); backdrop-filter: blur(6px); }\r
    .iwb-role-draft-ref-remove { position: absolute; top: 6px; right: 6px; width: 24px; height: 24px; padding: 0; display: flex; align-items: center; justify-content: center; border: 0; border-radius: var(--iwb-radius-sm); background: rgba(9,9,11,.68); color: #fff; cursor: pointer; backdrop-filter: blur(6px); transition: background .15s; }\r
    .iwb-role-draft-ref-remove:hover { background: var(--iwb-bad); }\r
    .iwb-role-draft-ref-body { padding: 7px; display: flex; flex-direction: column; gap: 5px; }\r
    .iwb-role-draft-ref-body .iwb-input { height: 28px; padding: 0 8px; font-size: var(--iwb-text-xs); border-radius: var(--iwb-radius-sm); }\r
    .iwb-role-upload-type { width: auto; min-width: 82px; height: 28px; padding: 0 8px; font-size: var(--iwb-text-xs); border-radius: var(--iwb-radius-sm); }\r
    .iwb-role-draft-ref-set { align-self: flex-start; padding: 0; border: 0; background: transparent; color: var(--iwb-faint); font-size: var(--iwb-text-xs); cursor: pointer; }\r
    .iwb-role-draft-ref-set:hover:not(:disabled) { color: var(--iwb-accent); }\r
    .iwb-role-draft-ref-set:disabled { color: var(--iwb-ok); opacity: 1; cursor: default; }\r
    .iwb-role-ref-empty { width: 100%; min-height: 116px; padding: 16px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 6px; border: 1px dashed var(--iwb-line-2); border-radius: var(--iwb-radius-lg); background: var(--iwb-surface); color: var(--iwb-muted); cursor: pointer; text-align: center; transition: border-color .16s, background .16s, color .16s; }\r
    .iwb-role-ref-empty:hover:not(:disabled) { border-color: var(--iwb-accent); background: var(--iwb-accent-soft); color: var(--iwb-text); }\r
    .iwb-role-ref-empty svg { color: var(--iwb-faint); }\r
    .iwb-role-ref-empty strong { font-size: var(--iwb-text-sm); font-weight: 600; color: var(--iwb-text); }\r
    .iwb-role-ref-empty span { font-size: var(--iwb-text-xs); color: var(--iwb-faint); line-height: 1.5; }\r
    .iwb-role-kind-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }\r
    .iwb-role-kind-btn { position: relative; display: flex; flex-direction: column; gap: 2px; padding: 10px 10px 9px; border: 1px solid var(--iwb-line); border-radius: var(--iwb-radius-md); background: var(--iwb-surface); color: var(--iwb-text); text-align: left; cursor: pointer; transition: border-color .16s, background .16s, box-shadow .16s; }\r
    .iwb-role-kind-btn:hover { border-color: var(--iwb-line-2); background: var(--iwb-surface-2); }\r
    .iwb-role-kind-btn.active { border-color: var(--iwb-accent); background: var(--iwb-accent-soft); box-shadow: 0 0 0 1px var(--iwb-accent-soft); }\r
    .iwb-role-kind-label { padding-right: 18px; font-size: var(--iwb-text-sm); font-weight: 600; }\r
    .iwb-role-kind-desc { color: var(--iwb-faint); font-size: var(--iwb-text-2xs); }\r
    .iwb-role-kind-check { position: absolute; top: 8px; right: 8px; width: 16px; height: 16px; border-radius: 50%; display: flex; align-items: center; justify-content: center; background: var(--iwb-accent); color: var(--iwb-bg); }\r
    .iwb-role-create-note { padding-top: 2px; color: var(--iwb-faint); font-size: var(--iwb-text-xs); line-height: 1.55; }\r
    .iwb-role-create > .iwb-role-advanced { margin: 0; }\r
    .iwb-role-create-footer { flex-direction: row; align-items: center; justify-content: space-between; gap: 16px; flex-wrap: wrap; }\r
    .iwb-role-create-footer > .iwb-gen-actions { order: 2; flex: 0 0 auto; gap: 8px; }\r
    .iwb-role-create-footer > .iwb-foot-hint { order: 1; flex: 1 1 240px; min-width: 0; line-height: 1.5; }\r
    .iwb-role-create-footer .iwb-gen-actions > .iwb-btn { height: 40px; border-radius: 10px; }\r
    .iwb-role-create-footer .iwb-gen-actions > .iwb-btn.primary.big { flex: 0 0 auto; min-width: 168px; padding: 0 22px; }\r
    @container (max-width: 720px) {\r
      .iwb-role-panel-head.iwb-role-create-head,\r
      .iwb-role-layout .iwb-prompt-footer.iwb-role-create-footer { padding-left: 14px; padding-right: 14px; }\r
      .iwb-role-create-body { padding: 14px; }\r
      .iwb-role-create-grid { grid-template-columns: 1fr; }\r
      .iwb-role-create-footer { align-items: stretch; }\r
      .iwb-role-create-footer > .iwb-gen-actions { width: 100%; flex-wrap: wrap; }\r
      .iwb-role-create-footer .iwb-gen-actions > .iwb-btn { flex: 1 1 auto; }\r
    }\r
\r
    /* Settings section */\r
    .iwb-settings-page { display: flex; flex-direction: column; gap: 16px; padding: 4px 2px 24px; color: var(--iwb-text); }\r
    .iwb-settings-page .iwb-error-banner { margin: 0; }\r
    .iwb-settings-loading { display: flex; align-items: center; gap: 8px; padding: 28px 4px; color: var(--iwb-muted); font-size: var(--iwb-text-sm); }\r
    .iwb-settings-card { border: 1px solid var(--iwb-line); border-radius: var(--iwb-radius-lg); background: var(--iwb-surface-2); overflow: hidden; }\r
    .iwb-settings-card-head { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 14px 16px; border-bottom: 1px solid var(--iwb-line); }\r
    .iwb-settings-card-title { display: flex; align-items: center; gap: 7px; font-size: var(--iwb-text-md); font-weight: 600; color: var(--iwb-text); }\r
    .iwb-settings-card-sub { color: var(--iwb-faint); font-size: var(--iwb-text-xs); }\r
    .iwb-settings-card-body { display: flex; flex-direction: column; gap: 14px; padding: 16px; }\r
    .iwb-settings-grid2 { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 12px; }\r
    .iwb-settings-inline { display: flex; align-items: center; gap: 6px; }\r
    .iwb-settings-inline .iwb-input { flex: 1; min-width: 0; }\r
    .iwb-settings-check { display: inline-flex; align-items: center; gap: 7px; font-size: var(--iwb-text-sm); color: var(--iwb-muted); line-height: 1.5; cursor: pointer; }\r
    .iwb-settings-check input { accent-color: var(--iwb-accent); }\r
    .iwb-settings-hint { color: var(--iwb-faint); font-size: var(--iwb-text-xs); line-height: 1.55; }\r
    .iwb-settings-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; padding-top: 2px; }\r
    .iwb-settings-msg { padding: 9px 11px; border: 1px solid var(--iwb-line); border-radius: var(--iwb-radius-md); background: var(--iwb-surface-2); font-size: var(--iwb-text-sm); color: var(--iwb-muted); }\r
    .iwb-settings-msg.ok { color: var(--iwb-ok); border-color: var(--iwb-ok); }\r
    .iwb-settings-msg.bad { color: var(--iwb-bad); border-color: var(--iwb-bad); }\r
\r
    /* AI \u8BC4\u56FE / \u53C2\u8003\u56FE\u7406\u89E3 / \u9879\u76EE\u4E0E\u5206\u955C */\r
    .iwb-result-review { border: 0; background: transparent; padding: 0; margin: 0; text-align: left; font-size: 10px; cursor: pointer; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }\r
    .iwb-result-review.good { color: var(--iwb-ok); }\r
    .iwb-result-review.warn { color: var(--iwb-warn); }\r
    .iwb-result-review.bad { color: var(--iwb-bad); }\r
    .iwb-result-review:hover { text-decoration: underline; text-underline-offset: 2px; }\r
    .iwb-result-badge { display: inline-flex; align-items: center; margin-right: 5px; padding: 0 4px; font-size: 9px; line-height: 1.5; }\r
    .iwb-ref-ai { display: inline-flex; align-items: center; gap: 3px; margin-top: 3px; height: 20px; padding: 0 6px; border: 1px solid var(--iwb-line); border-radius: 6px; background: var(--iwb-surface); color: var(--iwb-accent); font-size: 9.5px; cursor: pointer; }\r
    .iwb-ref-ai:hover { border-color: var(--iwb-accent); background: var(--iwb-accent-soft); }\r
    .iwb-project-row { display: flex; align-items: center; gap: 6px; padding: 0 16px 9px; flex-shrink: 0; }\r
    .iwb-project-row-label { color: var(--iwb-faint); font-size: 10.5px; flex-shrink: 0; }\r
    .iwb-project-select { flex: 1; min-width: 0; height: 30px; font-size: 11.5px; padding: 0 8px; }\r
    .iwb-project-row .iwb-btn { height: 30px; flex-shrink: 0; }\r
    .iwb-modal.iwb-review-modal, .iwb-modal.iwb-refanalyze-modal { width: min(920px, 100%); }\r
    .iwb-modal.iwb-project-modal { width: min(1040px, 100%); }\r
    .iwb-review-body { display: grid; grid-template-columns: minmax(0, 280px) minmax(0, 1fr); gap: 16px; overflow: auto; }\r
    .iwb-review-media { display: flex; flex-direction: column; gap: 8px; min-width: 0; }\r
    .iwb-review-media .iwb-img { width: 100%; max-height: 300px; object-fit: contain; border-radius: 12px; background: var(--iwb-surface-2); }\r
    .iwb-review-prompt { font-size: 12px; color: var(--iwb-muted); line-height: 1.55; max-height: 120px; overflow: auto; white-space: pre-wrap; }\r
    .iwb-review-result { min-width: 0; display: flex; flex-direction: column; gap: 12px; padding: 2px 2px 4px; overflow: auto; }\r
    .iwb-review-state { display: flex; flex-direction: column; align-items: flex-start; gap: 9px; padding: 18px 14px; border: 1px solid var(--iwb-line); border-radius: 12px; background: var(--iwb-surface-2); color: var(--iwb-muted); font-size: 12px; }\r
    .iwb-review-state:not(.bad) { flex-direction: row; align-items: center; }\r
    .iwb-review-overall { display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; }\r
    .iwb-review-score { font-size: 34px; font-weight: 750; line-height: 1; }\r
    .iwb-review-overall.good .iwb-review-score { color: var(--iwb-ok); }\r
    .iwb-review-overall.warn .iwb-review-score { color: var(--iwb-warn); }\r
    .iwb-review-overall.bad .iwb-review-score { color: var(--iwb-bad); }\r
    .iwb-review-score-unit { color: var(--iwb-muted); font-size: 11px; }\r
    .iwb-review-scores { display: flex; flex-direction: column; gap: 6px; padding: 10px; border: 1px solid var(--iwb-line); border-radius: 12px; background: var(--iwb-surface-2); }\r
    .iwb-review-score-row { display: grid; grid-template-columns: 78px minmax(0, 1fr) 30px; align-items: center; gap: 7px; font-size: 10.5px; }\r
    .iwb-review-score-label { color: var(--iwb-faint); }\r
    .iwb-review-bar { height: 6px; border-radius: 999px; background: var(--iwb-line); overflow: hidden; }\r
    .iwb-review-bar-fill { display: block; height: 100%; border-radius: 999px; background: var(--iwb-accent); }\r
    .iwb-review-bar-fill.good { background: var(--iwb-ok); }\r
    .iwb-review-bar-fill.warn { background: var(--iwb-warn); }\r
    .iwb-review-bar-fill.bad { background: var(--iwb-bad); }\r
    .iwb-review-score-num { text-align: right; color: var(--iwb-muted); font-variant-numeric: tabular-nums; }\r
    .iwb-review-block { padding: 10px; border: 1px solid var(--iwb-line); border-radius: 12px; background: var(--iwb-surface-2); }\r
    .iwb-review-block-title { font-size: 10.5px; color: var(--iwb-faint); margin-bottom: 5px; }\r
    .iwb-review-block ul { margin: 0; padding-left: 16px; font-size: 11.5px; line-height: 1.65; color: var(--iwb-text); }\r
    .iwb-review-block li + li { margin-top: 2px; }\r
    .iwb-review-notes { color: var(--iwb-muted); font-size: 11px; line-height: 1.55; }\r
    .iwb-review-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 7px; padding-top: 2px; }\r
    .iwb-review-summary { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; }\r
    .iwb-refanalyze-body { display: grid; grid-template-columns: minmax(0, 220px) minmax(0, 1fr); gap: 16px; overflow: auto; }\r
    .iwb-refanalyze-media { display: flex; align-items: flex-start; }\r
    .iwb-refanalyze-media .iwb-img { width: 100%; max-height: 260px; object-fit: contain; border-radius: 12px; background: var(--iwb-surface-2); }\r
    .iwb-refanalyze-content { min-width: 0; display: flex; flex-direction: column; gap: 10px; overflow: auto; }\r
    .iwb-refanalyze-summary { font-size: 12px; line-height: 1.65; color: var(--iwb-text); }\r
    .iwb-refanalyze-tags { flex-wrap: wrap; gap: 4px; }\r
    .iwb-refanalyze-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(130px, 1fr)); gap: 7px; }\r
    .iwb-refanalyze-item { display: flex; flex-direction: column; gap: 3px; padding: 7px 8px; border: 1px solid var(--iwb-line); border-radius: 9px; background: var(--iwb-surface-2); font-size: 10.5px; line-height: 1.5; color: var(--iwb-text); }\r
    .iwb-refanalyze-meta { display: flex; flex-wrap: wrap; gap: 5px; }\r
    .iwb-modal.iwb-refbatch-modal { width: min(760px, 100%); }\r
    .iwb-refbatch-body { overflow: auto; }\r
    .iwb-refbatch-res { display: flex; flex-direction: column; gap: 10px; }\r
    .iwb-refbatch-list { display: flex; flex-direction: column; gap: 8px; }\r
    .iwb-refbatch-item { display: flex; flex-direction: column; gap: 5px; padding: 10px; border: 1px solid var(--iwb-line); border-radius: 10px; background: var(--iwb-surface-2); }\r
    .iwb-refbatch-content { display: flex; flex-direction: column; gap: 5px; }\r
    .iwb-refbatch-summary { font-size: 11px; line-height: 1.55; color: var(--iwb-text); }\r
    .iwb-project-body { display: grid; grid-template-columns: 190px minmax(0, 1fr); gap: 16px; overflow: auto; }\r
    .iwb-project-list { display: flex; flex-direction: column; gap: 4px; min-width: 0; }\r
    .iwb-project-list-head { justify-content: space-between; align-items: center; margin-bottom: 4px; }\r
    .iwb-project-item { display: flex; flex-direction: column; gap: 2px; text-align: left; padding: 8px 9px; border: 1px solid transparent; border-radius: 9px; background: transparent; color: var(--iwb-text); cursor: pointer; }\r
    .iwb-project-item:hover { background: var(--iwb-surface-2); }\r
    .iwb-project-item.active { background: var(--iwb-accent-soft); border-color: var(--iwb-accent); }\r
    .iwb-project-item-name { font-size: 12px; font-weight: 550; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\r
    .iwb-project-item-meta { font-size: 10px; color: var(--iwb-faint); }\r
    .iwb-project-editor { display: flex; flex-direction: column; gap: 10px; min-width: 0; }\r
    .iwb-project-grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 9px; }\r
    .iwb-project-field { display: flex; flex-direction: column; gap: 4px; min-width: 0; }\r
    .iwb-project-field .iwb-input, .iwb-project-field .iwb-textarea { font-size: 12px; }\r
    .iwb-project-actions { display: flex; align-items: center; flex-wrap: wrap; gap: 7px; }\r
    .iwb-project-shots { display: flex; flex-direction: column; gap: 8px; padding-top: 10px; border-top: 1px solid var(--iwb-line); }\r
    .iwb-project-shots-head { justify-content: space-between; align-items: center; gap: 8px; flex-wrap: wrap; }\r
    .iwb-project-shot-list { display: flex; flex-direction: column; gap: 5px; max-height: 230px; overflow: auto; }\r
    .iwb-project-shot { display: flex; align-items: flex-start; gap: 8px; padding: 8px 9px; border: 1px solid var(--iwb-line); border-radius: 10px; background: var(--iwb-surface-2); }\r
    .iwb-project-shot-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }\r
    .iwb-project-shot-title { font-size: 11.5px; font-weight: 550; }\r
    .iwb-project-shot-prompt { font-size: 10.5px; color: var(--iwb-muted); line-height: 1.5; max-height: 32px; overflow: hidden; }\r
    .iwb-project-shot-actions { display: flex; align-items: center; gap: 4px; flex-shrink: 0; }\r
    .iwb-project-shot-add { display: flex; flex-direction: column; gap: 6px; padding: 9px; border: 1px dashed var(--iwb-line-2); border-radius: 10px; }\r
    .iwb-project-shot-row { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 6px; }\r
    .iwb-project-shot-row .iwb-input { height: 30px; font-size: 11px; }\r
    .iwb-project-shot-add .iwb-textarea { font-size: 11.5px; }\r
    .iwb-project-shot-add > .iwb-btn { align-self: flex-start; }\r
    /* Modals, overlays, misc */\r
    .iwb-modal-overlay, .iwb-lightbox { background: var(--iwb-overlay); backdrop-filter: blur(14px); }\r
    .iwb-modal { border-radius: var(--iwb-radius-2xl); background: var(--iwb-surface); border: 1px solid var(--iwb-line-2); box-shadow: var(--iwb-shadow-modal); }\r
    .iwb-modal-head { padding: 18px 22px 14px; }\r
    .iwb-modal-title { font-size: var(--iwb-text-xl); font-weight: 650; letter-spacing: -.01em; }\r
    .iwb-modal-sub { color: var(--iwb-faint); }\r
    .iwb-modal-body { padding: 16px 22px; }\r
    .iwb-modal-foot { padding: 14px 22px; background: var(--iwb-surface); }\r
    @media (max-width: 720px) {\r
      .iwb-modal-overlay, .iwb-lightbox { padding: 12px; }\r
      .iwb-modal { max-height: 92vh; border-radius: var(--iwb-radius-xl); }\r
    }\r
    .iwb-provider-card { background: var(--iwb-accent-soft); border-color: transparent; border-radius: var(--iwb-radius-lg); }\r
    .iwb-provider-icon { background: var(--iwb-accent-soft); color: var(--iwb-accent); }\r
    .iwb-storage-stats, .iwb-config-section { background: var(--iwb-surface-2); border-color: var(--iwb-line); border-radius: var(--iwb-radius-lg); }\r
    .iwb-toast, .iwb-global-toast { background: var(--iwb-text); color: var(--iwb-bg); border: 0; border-radius: var(--iwb-radius-md); box-shadow: var(--iwb-shadow-sm); }\r
    .iwb-toast.error, .iwb-global-toast.error { background: var(--iwb-bad); color: #fff; }\r
    .iwb-toast.success, .iwb-global-toast.success { background: var(--iwb-text); color: var(--iwb-bg); }\r
    .iwb-spinner { border-color: var(--iwb-line-2); border-top-color: var(--iwb-accent); }\r
    .iwb-preview-img, .iwb-compare-img { background: var(--iwb-surface-2); border-color: var(--iwb-line); border-radius: var(--iwb-radius-lg); }\r
    .iwb-zoom-tools { background: var(--iwb-surface); border-color: var(--iwb-line); }\r
    .iwb-zoom-btn, .iwb-zoom-pct { color: var(--iwb-text); }\r
    .iwb-zoom-btn:hover:not(:disabled), .iwb-zoom-pct:hover { background: var(--iwb-surface-2); }\r
    .iwb-img-ph { background: var(--iwb-surface-2); color: var(--iwb-faint); }\r
    .iwb-result-error, .iwb-live-err { color: var(--iwb-bad); }\r
    .iwb-error-banner, .iwb-result-banner.bad { color: var(--iwb-bad); background: transparent; border-color: var(--iwb-bad); }\r
    .iwb-result-banner.ok { color: var(--iwb-ok); background: transparent; border-color: var(--iwb-ok); }\r
    .iwb-locked-hint { color: var(--iwb-accent); background: var(--iwb-accent-soft); border-color: transparent; }\r
    .iwb-lightbox-inner .iwb-zoom-img { background: var(--iwb-surface-2); }\r
    .iwb-lightbox-close { background: var(--iwb-surface); border-color: var(--iwb-line); }\r
    .iwb-box-x { background: var(--iwb-surface); color: var(--iwb-text); border-color: var(--iwb-line-2); }\r
    .iwb-lib-detail-img .iwb-img { object-fit: contain; }\r
    .iwb-type-btn { background: var(--iwb-surface-2); border-color: var(--iwb-line); border-radius: var(--iwb-radius-md); }\r
    .iwb-type-btn:hover { background: var(--iwb-surface-2); border-color: var(--iwb-line-2); }\r
    .iwb-type-btn.active { background: var(--iwb-accent-soft); border-color: var(--iwb-accent); color: var(--iwb-accent); }\r
    .iwb-source-card img { background: var(--iwb-surface-2); }\r
    .iwb-task-row, .iwb-version-row { background: var(--iwb-surface-2); border-color: var(--iwb-line); border-radius: var(--iwb-radius-lg); }\r
\r
    /* \u6D45\u8272\u4E3B\u9898\uFF1ADSH light \u4E3B\u9898\u4E0B body \u4E0D\u5E26 data-ds-dark-theme */\r
    body:not([data-ds-dark-theme]) .iwb-root,\r
    body:not([data-ds-dark-theme]) .iwb-toolcard,\r
    body:not([data-ds-dark-theme]) .iwb-global-toast,\r
    body:not([data-ds-dark-theme]) .iwb-settings-page {\r
      --iwb-bg: #f2f2ef;\r
      --iwb-panel: #ffffff;\r
      --iwb-panel-2: #f5f5f2;\r
      --iwb-surface: #ffffff;\r
      --iwb-surface-2: #f5f5f2;\r
      --iwb-glass: rgba(255,255,255,.88);\r
      --iwb-line: rgba(9,9,11,.08);\r
      --iwb-line-2: rgba(9,9,11,.16);\r
      --iwb-text: #111113;\r
      --iwb-muted: #62626c;\r
      --iwb-faint: #9898a2;\r
      --iwb-accent: #5b4bff;\r
      --iwb-accent-soft: rgba(91,75,255,.10);\r
      --iwb-accent-2: #0f9f8f;\r
      --iwb-primary: #111113;\r
      --iwb-primary-hover: #000000;\r
      --iwb-cta-bg: #111113;\r
      --iwb-cta-fg: #ffffff;\r
      --iwb-ok: #16a34a;\r
      --iwb-ok-soft: rgba(22,163,74,.10);\r
      --iwb-bad: #e11d48;\r
      --iwb-bad-soft: rgba(225,29,72,.10);\r
      --iwb-warn: #d97706;\r
      --iwb-warn-soft: rgba(217,119,6,.10);\r
      --iwb-dot: rgba(9,9,11,.09);\r
      --iwb-overlay: rgba(15,15,18,.38);\r
      --iwb-media-bg: #ececf0;\r
      --iwb-media-bg-2: #f4f4f7;\r
      --iwb-card-overlay: linear-gradient(180deg, rgba(0,0,0,0) 28%, rgba(0,0,0,.78) 100%);\r
      --iwb-shadow: 0 18px 48px rgba(15,15,20,.14), 0 2px 8px rgba(15,15,20,.07);\r
      --iwb-shadow-sm: 0 6px 18px rgba(15,15,20,.08);\r
      --iwb-shadow-hover: 0 12px 30px rgba(15,15,20,.10);\r
      --iwb-shadow-modal: 0 32px 80px rgba(15,15,20,.24);\r
      --iwb-focus-ring: rgba(91,75,255,.35);\r
    }\r
    body:not([data-ds-dark-theme]) .iwb-root { color-scheme: light; }\r
    body:not([data-ds-dark-theme]) .iwb-root ::-webkit-scrollbar-thumb { background: rgba(9,9,11,.2); border: 2px solid transparent; background-clip: padding-box; }\r
    body:not([data-ds-dark-theme]) .iwb-root ::-webkit-scrollbar-thumb:hover { background: rgba(9,9,11,.32); border: 2px solid transparent; background-clip: padding-box; }\r
    body:not([data-ds-dark-theme]) .iwb-root .iwb-side-tab.active,\r
    body:not([data-ds-dark-theme]) .iwb-root .iwb-edit-kind-btn.active { box-shadow: 0 1px 2px rgba(15,15,20,.08), 0 0 0 1px var(--iwb-line); }\r
    body:not([data-ds-dark-theme]) .iwb-root .iwb-lib-check { border-color: rgba(255,255,255,.9); background-color: rgba(9,9,11,.3); }\r
\r
    @media (max-width: 1100px) {\r
      .iwb-workspace > .iwb-right, .iwb-library-layout > .iwb-lib-detail { border-left: 0; border-top: 1px solid var(--iwb-line); }\r
    }\r
    @media (max-width: 760px) {\r
      .iwb-topbar { padding: 0 12px; }\r
      .iwb-brand .iwb-title { display: none; }\r
      .iwb-modebar { padding: 8px 12px 2px; }\r
      .iwb-mode-goal { display: none; }\r
      .iwb-workspace, .iwb-library-layout, .iwb-role-layout { padding: 10px 12px; overflow-y: auto; gap: 12px; }\r
      .iwb-results { margin: 0 12px 12px; }\r
      .iwb-results-bar { flex-wrap: wrap; gap: 8px; }\r
      .iwb-history-tools { flex: 1 1 100%; }\r
      .iwb-lib-toolbar { flex-wrap: wrap; }\r
      .iwb-workspace > .iwb-side, .iwb-library-layout > .iwb-side, .iwb-role-layout > .iwb-side { border-right: 0; border-bottom: 1px solid var(--iwb-line); }\r
      .iwb-workspace > .iwb-right, .iwb-library-layout > .iwb-lib-detail { border-left: 0; border-top: 1px solid var(--iwb-line); }\r
    }\r
\r
    /* Right sidebar compact workbench */\r
    .iwb-rb-root { height: 100%; min-height: 0; overflow: hidden; background: var(--iwb-bg); color: var(--iwb-text); }\r
    .iwb-rb-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 12px 14px; border-bottom: 1px solid var(--iwb-line); background: var(--iwb-surface); flex-shrink: 0; }\r
    .iwb-rb-title { display: flex; align-items: center; gap: 7px; min-width: 0; }\r
    .iwb-rb-title-text { font-size: var(--iwb-text-md); font-weight: 650; white-space: nowrap; }\r
    .iwb-rb-session { font-size: var(--iwb-text-2xs); color: var(--iwb-faint); border: 1px solid var(--iwb-line); border-radius: var(--iwb-radius-pill); padding: 1px 6px; white-space: nowrap; }\r
    .iwb-rb-head-actions { display: flex; align-items: center; gap: 6px; flex-shrink: 0; }\r
    .iwb-rb-scroll { flex: 1; min-height: 0; overflow-y: auto; padding: 12px; display: flex; flex-direction: column; gap: 12px; }\r
    .iwb-rb-card { border: 1px solid var(--iwb-line); border-radius: var(--iwb-radius-lg); background: var(--iwb-surface); padding: 12px; display: flex; flex-direction: column; gap: 10px; }\r
    .iwb-rb-card-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }\r
    .iwb-rb-card-title { display: flex; align-items: center; gap: 6px; font-size: var(--iwb-text-sm); font-weight: 600; min-width: 0; }\r
    .iwb-rb-hint { font-size: var(--iwb-text-xs); color: var(--iwb-faint); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\r
    .iwb-rb-hint.warn { color: var(--iwb-warn); }\r
    .iwb-rb-prompt { width: 100%; min-height: 76px; resize: vertical; line-height: 1.55; padding: 8px 9px; }\r
    .iwb-rb-opts { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 6px; }\r
    .iwb-rb-opt { display: flex; flex-direction: column; gap: 3px; min-width: 0; }\r
    .iwb-rb-opt > span { font-size: var(--iwb-text-2xs); color: var(--iwb-faint); }\r
    .iwb-rb-opt .iwb-input { width: 100%; min-width: 0; height: 28px; padding: 0 6px; }\r
    .iwb-rb-generate-row { display: flex; align-items: center; gap: 8px; justify-content: space-between; }\r
    .iwb-rb-check { display: inline-flex; align-items: center; gap: 5px; font-size: var(--iwb-text-xs); color: var(--iwb-muted); cursor: pointer; }\r
    .iwb-rb-check input { accent-color: var(--iwb-accent); }\r
    .iwb-rb-spacer { flex: 1; }\r
    .iwb-rb-gen { height: 30px; padding: 0 12px; font-size: var(--iwb-text-sm); }\r
    .iwb-rb-note { font-size: var(--iwb-text-2xs); color: var(--iwb-faint); line-height: 1.5; }\r
    .iwb-rb-job { border-color: var(--iwb-accent); background: var(--iwb-accent-soft); }\r
    .iwb-rb-job-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }\r
    .iwb-rb-job-meta { font-size: var(--iwb-text-2xs); color: var(--iwb-faint); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\r
    .iwb-rb-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(108px, 1fr)); gap: 8px; }\r
    .iwb-rb-item { display: flex; flex-direction: column; gap: 5px; min-width: 0; }\r
    .iwb-rb-thumb { display: block; width: 100%; padding: 0; border: 1px solid var(--iwb-line); border-radius: var(--iwb-radius-md); overflow: hidden; background: var(--iwb-surface-2); aspect-ratio: 3 / 4; cursor: pointer; }\r
    .iwb-rb-thumb:hover { border-color: var(--iwb-line-2); }\r
    .iwb-rb-img { width: 100%; height: 100%; object-fit: cover; display: block; }\r
    .iwb-rb-item-actions { display: flex; justify-content: flex-end; gap: 4px; flex-wrap: wrap; }\r
    .iwb-rb-empty { padding: 18px 10px; }\r
    .iwb-rb-error { display: flex; align-items: center; gap: 8px; justify-content: space-between; padding: 8px 10px; border: 1px solid var(--iwb-bad); background: var(--iwb-bad-soft); border-radius: var(--iwb-radius-md); color: var(--iwb-bad); font-size: var(--iwb-text-xs); }\r
    .iwb-rb-img-ph { width: 100%; height: 100%; display: flex; align-items: center; justify-content: center; color: var(--iwb-faint); }\r
    .iwb-rb-prompt-tools { display: flex; align-items: center; gap: 6px; }\r
    .iwb-rb-tpl { flex: 1; min-width: 0; height: 28px; padding: 0 6px; }\r
    .iwb-rb-tpl.iwb-input.small { height: 30px; padding: 0 8px; font-size: var(--iwb-text-xs); line-height: normal; }\r
    .iwb-rb-ai { height: 28px; padding: 0 8px; font-size: var(--iwb-text-xs); flex-shrink: 0; }\r
    .iwb-rb-refwarn { display: flex; align-items: flex-start; gap: 5px; padding: 7px 8px; border: 1px solid var(--iwb-line); border-radius: var(--iwb-radius-sm); background: var(--iwb-surface-2); color: var(--iwb-muted); font-size: var(--iwb-text-2xs); line-height: 1.5; }\r
    .iwb-rb-assist { border: 1px solid var(--iwb-line); border-radius: var(--iwb-radius-md); background: var(--iwb-surface-2); padding: 8px; display: flex; flex-direction: column; gap: 8px; }\r
    .iwb-rb-assist.error { border-color: var(--iwb-bad); }\r
    .iwb-rb-assist-head { display: flex; align-items: center; gap: 6px; }\r
    .iwb-rb-assist-head .iwb-rb-hint { flex: 1; }\r
    .iwb-rb-assist-body { display: flex; flex-direction: column; gap: 6px; }\r
    .iwb-rb-assist-prompt { max-height: 150px; overflow-y: auto; padding: 8px; border: 1px solid var(--iwb-line); border-radius: var(--iwb-radius-sm); background: var(--iwb-surface); color: var(--iwb-text); font-size: var(--iwb-text-sm); line-height: 1.6; white-space: pre-wrap; word-break: break-word; }\r
    .iwb-rb-assist-actions { display: flex; align-items: center; gap: 5px; flex-wrap: wrap; }\r
    .iwb-rb-detail-backdrop { position: fixed; inset: 0; z-index: var(--iwb-z-modal); display: flex; align-items: center; justify-content: center; padding: 22px; overflow-y: auto; background: var(--iwb-overlay); backdrop-filter: blur(14px); animation: iwb-fade .16s ease-out; }\r
    .iwb-rb-detail { width: min(520px, 100%); max-width: 100%; max-height: min(86vh, 820px); overflow-y: auto; overscroll-behavior: contain; padding: 18px 20px; border: 1px solid var(--iwb-line-2); border-radius: var(--iwb-radius-2xl); background: var(--iwb-surface); color: var(--iwb-text); display: flex; flex-direction: column; gap: 12px; box-shadow: var(--iwb-shadow-modal); animation: iwb-pop .18s ease-out; }\r
    .iwb-rb-detail-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; }\r
    .iwb-rb-detail-title { font-size: var(--iwb-text-xl); font-weight: 650; letter-spacing: -.01em; }\r
    .iwb-rb-detail-media { display: flex; align-items: center; justify-content: center; max-height: 52vh; overflow: hidden; border-radius: var(--iwb-radius-lg); background: var(--iwb-media-bg); border: 1px solid var(--iwb-line); }\r
    .iwb-rb-detail-img { max-width: 100%; max-height: 52vh; object-fit: contain; display: block; }\r
    .iwb-rb-detail-prompt { max-height: 132px; overflow-y: auto; padding: 8px 9px; border: 1px solid var(--iwb-line); border-radius: var(--iwb-radius-md); background: var(--iwb-surface-2); font-size: var(--iwb-text-sm); line-height: 1.55; white-space: pre-wrap; word-break: break-word; }\r
    .iwb-rb-detail-meta { color: var(--iwb-faint); font-size: var(--iwb-text-2xs); }\r
    .iwb-rb-detail-actions { display: flex; flex-wrap: wrap; gap: 5px; }\r
    .iwb-rb-detail-actions .iwb-btn.tiny { height: 28px; padding: 0 8px; font-size: var(--iwb-text-xs); }\r
    .iwb-rb-review { display: flex; flex-direction: column; gap: 6px; padding: 9px; border: 1px solid var(--iwb-line); border-radius: var(--iwb-radius-md); background: var(--iwb-surface-2); }\r
    .iwb-rb-review-prompt { max-height: 120px; overflow: auto; margin: 0; }\r
    @media (max-width: 720px) {\r
      .iwb-rb-detail-backdrop { padding: 12px; }\r
      .iwb-rb-detail { max-height: 92vh; border-radius: var(--iwb-radius-xl); }\r
    }\r
\r
    /* Generation confirmation */\r
    .iwb-confirm-modal { width: min(780px, 100%); }\r
    .iwb-confirm-modal .iwb-modal-body { min-height: 0; overflow-y: auto; }\r
    .iwb-confirm-body { gap: 10px; }\r
    .iwb-confirm-chips { display: flex; flex-wrap: wrap; gap: 6px; flex-shrink: 0; }\r
    .iwb-confirm-chip { display: inline-flex; align-items: center; padding: 3px 8px; border-radius: var(--iwb-radius-pill); border: 1px solid var(--iwb-line); background: var(--iwb-surface-2); color: var(--iwb-muted); font-size: var(--iwb-text-xs); max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\r
    .iwb-confirm-prompts { display: flex; flex-direction: column; gap: 8px; flex-shrink: 0; }\r
    .iwb-prompt-exec-list { display: flex; flex-direction: column; gap: 8px; flex-shrink: 0; }\r
    .iwb-prompt-exec-block { display: flex; flex-direction: column; gap: 6px; padding: 10px 11px; border: 1px solid var(--iwb-line); border-radius: 12px; background: var(--iwb-surface-2); flex-shrink: 0; }\r
    .iwb-prompt-exec-title { display: flex; align-items: center; gap: 7px; font-size: 11.5px; font-weight: 600; color: var(--iwb-text); }\r
    .iwb-prompt-exec-label { font-size: 10.5px; color: var(--iwb-faint); font-weight: 500; }\r
    .iwb-prompt-exec-pre { margin: 0; max-height: 230px; overflow: auto; font-size: 11.5px; line-height: 1.6; color: var(--iwb-text); background: var(--iwb-surface); border: 1px solid var(--iwb-line); }\r
    .iwb-prompt-exec-details summary { cursor: pointer; font-size: 10.5px; color: var(--iwb-muted); user-select: none; }\r
    .iwb-prompt-exec-details .iwb-prompt-pre { margin-top: 6px; }\r
    .iwb-confirm-refs { display: flex; align-items: flex-start; gap: 8px; padding: 8px 10px; border: 1px solid var(--iwb-line); border-radius: 10px; background: var(--iwb-surface-2); flex-shrink: 0; }\r
    .iwb-confirm-refs-label { flex-shrink: 0; font-size: 10.5px; color: var(--iwb-faint); font-weight: 500; padding-top: 1px; }\r
    .iwb-confirm-refs-list { display: flex; flex-wrap: wrap; gap: 4px; min-width: 0; }\r
    .iwb-confirm-ref-chip { padding: 2px 7px; border-radius: var(--iwb-radius-pill); background: var(--iwb-surface-2); border: 1px solid var(--iwb-line); color: var(--iwb-muted); font-size: var(--iwb-text-2xs); max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\r
    .iwb-confirm-note { font-size: 10.5px; color: var(--iwb-faint); line-height: 1.55; flex-shrink: 0; }\r
    .iwb-task-prompt { margin-top: 2px; }\r
    .iwb-task-prompt-summary { cursor: pointer; font-size: 10.5px; color: var(--iwb-muted); user-select: none; }\r
    .iwb-task-prompt-summary:hover { color: var(--iwb-text); }\r
    .iwb-task-prompt-body { margin-top: 7px; }\r
    .iwb-result-prompt-btn { display: block; width: 100%; border: 0; background: transparent; color: inherit; padding: 0; margin: 0; text-align: left; cursor: pointer; font: inherit; }\r
    .iwb-result-prompt-btn:hover { color: var(--iwb-accent); text-decoration: underline; text-underline-offset: 2px; }\r
    .iwb-consistency-grid { grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); align-items: start; }\r
    .iwb-consistency-card { display: flex; flex-direction: column; }\r
    .iwb-consistency-card .iwb-img { height: 150px; }\r
    .iwb-consistency-card.fail { align-items: stretch; justify-content: flex-start; }\r
    .iwb-consistency-body { padding: 8px; display: flex; flex-direction: column; gap: 6px; }\r
    .iwb-consistency-body .iwb-consistency-score { gap: 5px; }\r
    .iwb-consistency-body .iwb-input.small { flex: 1 1 90px; min-width: 76px; }\r
    .iwb-consistency-prompt { font-size: 10.5px; line-height: 1.45; color: var(--iwb-muted); max-height: 44px; overflow: auto; }\r
    .iwb-consistency-tags { display: flex; flex-wrap: wrap; gap: 4px; }\r
    .iwb-consistency-tag { height: 22px; padding: 0 7px; border-radius: var(--iwb-radius-pill); border: 1px solid var(--iwb-line); background: var(--iwb-surface-2); color: var(--iwb-muted); font-size: var(--iwb-text-2xs); cursor: pointer; }\r
    .iwb-consistency-tag:hover { color: var(--iwb-text); border-color: var(--iwb-line-2); }\r
    .iwb-consistency-tag.active { color: var(--iwb-accent); border-color: var(--iwb-accent); background: var(--iwb-accent-soft); }\r
    .iwb-consistency-advice { font-size: 10.5px; color: var(--iwb-muted); background: var(--iwb-surface); border: 1px solid var(--iwb-line); border-radius: 8px; padding: 6px 8px; line-height: 1.5; }\r
    .iwb-consistency-ai .iwb-foot-hint { line-height: 1.4; }\r
    .iwb-consistency-actions { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; }\r
\r
    .iwb-agent-draft-banner { display: flex; align-items: center; gap: 8px; margin: 8px 12px 0; padding: 8px 10px; border: 1px solid var(--iwb-accent); border-radius: 10px; background: var(--iwb-accent-soft); color: var(--iwb-text); font-size: 11px; line-height: 1.45; flex-wrap: wrap; }\r
    .iwb-agent-draft-banner .iwb-agent-draft-text { flex: 1 1 220px; min-width: 0; }\r
    .iwb-modal.iwb-diff-modal { width: min(860px, 100%); }\r
    .iwb-diff-body { display: flex; flex-direction: column; gap: 12px; overflow: auto; }\r
    .iwb-diff-conflicts { display: flex; flex-direction: column; gap: 5px; padding: 9px 10px; border: 1px solid var(--iwb-warn); border-radius: 10px; background: var(--iwb-surface-2); }\r
    .iwb-diff-fields { display: flex; flex-direction: column; gap: 10px; }\r
    .iwb-diff-field { display: flex; flex-direction: column; gap: 5px; padding: 9px 10px; border: 1px solid var(--iwb-line); border-radius: 10px; background: var(--iwb-surface-2); }\r
    .iwb-diff-field-label { font-size: 11px; font-weight: 600; color: var(--iwb-text); }\r
    .iwb-diff-field-vals { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 8px; }\r
    .iwb-diff-before, .iwb-diff-after { min-width: 0; display: flex; flex-direction: column; gap: 4px; }\r
    .iwb-diff-before pre, .iwb-diff-after pre { margin: 0; padding: 7px 8px; border: 1px solid var(--iwb-line); border-radius: 8px; background: var(--iwb-panel); color: var(--iwb-muted); font-size: 10.5px; line-height: 1.5; white-space: pre-wrap; word-break: break-word; max-height: 160px; overflow: auto; }\r
    .iwb-diff-after pre { color: var(--iwb-text); border-color: var(--iwb-accent); }\r
    .iwb-diff-tag { font-size: 10px; color: var(--iwb-faint); }\r
    .iwb-diff-refs { display: flex; flex-direction: column; gap: 6px; }\r
    .iwb-diff-ref-row { display: flex; align-items: center; gap: 6px; padding: 7px 9px; border: 1px solid var(--iwb-line); border-radius: 8px; background: var(--iwb-surface-2); font-size: 11px; flex-wrap: wrap; }\r
    .iwb-modal.iwb-preferences-modal { width: min(640px, 100%); }\r
    .iwb-preferences-body { overflow: auto; }\r
    .iwb-preferences-form { display: flex; flex-direction: column; gap: 10px; }\r
    .iwb-preferences-two { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 10px; }\r
    @media (max-width: 720px) { .iwb-diff-field-vals, .iwb-preferences-two { grid-template-columns: 1fr; } }\r
\r
    .iwb-search-open, .iwb-budget-open { height: 32px; padding: 0 10px; font-size: 12px; border-radius: 10px; }\r
    .iwb-budget-open-label { max-width: 128px; overflow: hidden; text-overflow: ellipsis; }\r
    .iwb-modal.iwb-search-modal { width: min(760px, 100%); max-height: min(82vh, 760px); }\r
    .iwb-search-body { display: flex; flex-direction: column; gap: 10px; overflow: hidden; min-height: 0; }\r
    .iwb-search-input-wrap { display: flex; align-items: center; gap: 8px; padding: 0 10px; height: 44px; border: 1px solid var(--iwb-line-2); border-radius: 12px; background: var(--iwb-surface-2); color: var(--iwb-muted); flex-shrink: 0; }\r
    .iwb-search-global-input { flex: 1; min-width: 0; border: 0; background: transparent; height: 40px; padding: 0; font-size: 14px; }\r
    .iwb-search-global-input:focus { outline: none; }\r
    .iwb-search-filters { display: flex; flex-wrap: wrap; gap: 5px; flex-shrink: 0; }\r
    .iwb-search-groups { display: flex; flex-direction: column; gap: 12px; overflow-y: auto; min-height: 0; padding-right: 2px; }\r
    .iwb-search-group { display: flex; flex-direction: column; gap: 6px; }\r
    .iwb-search-group-head { display: flex; align-items: center; gap: 7px; }\r
    .iwb-search-group-title { font-size: 11px; font-weight: 700; letter-spacing: .3px; color: var(--iwb-muted); text-transform: uppercase; }\r
    .iwb-search-group-count { font-size: 10px; color: var(--iwb-faint); padding: 1px 6px; border-radius: 999px; background: rgba(255,255,255,.055); }\r
    .iwb-search-group-list { display: flex; flex-direction: column; gap: 5px; }\r
    .iwb-search-result { display: flex; align-items: center; gap: 10px; padding: 7px 8px; border: 1px solid var(--iwb-line); border-radius: 11px; background: linear-gradient(180deg, rgba(255,255,255,.045), rgba(255,255,255,.02)); transition: border-color .16s, background .16s, transform .12s; }\r
    .iwb-search-result:hover { border-color: var(--iwb-line-2); background: linear-gradient(180deg, rgba(255,255,255,.075), rgba(255,255,255,.035)); transform: translateY(-1px); }\r
    .iwb-search-result-cover { width: 46px; height: 46px; border-radius: 9px; border: 1px solid var(--iwb-line); background: linear-gradient(145deg, #0c0f16, #090b10); overflow: hidden; display: flex; align-items: center; justify-content: center; color: var(--iwb-faint); flex-shrink: 0; }\r
    .iwb-search-result-img { width: 100%; height: 100%; object-fit: cover; display: block; }\r
    .iwb-search-result-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 3px; }\r
    .iwb-search-result-title { font-size: 12.5px; font-weight: 600; color: var(--iwb-text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\r
    .iwb-search-result-sub { font-size: 10.5px; color: var(--iwb-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\r
    .iwb-search-result-tags { display: flex; flex-wrap: wrap; gap: 4px; }\r
    .iwb-search-result-tag { font-size: var(--iwb-text-2xs); color: var(--iwb-muted); padding: 1px 6px; border-radius: var(--iwb-radius-pill); border: 1px solid var(--iwb-line); background: var(--iwb-surface-2); }\r
    .iwb-search-result-actions { display: flex; align-items: center; gap: 5px; flex-shrink: 0; flex-wrap: wrap; justify-content: flex-end; }\r
    .iwb-search-empty { padding: 26px 14px; }\r
    .iwb-search-loading { display: flex; flex-direction: row; align-items: center; justify-content: center; gap: 8px; padding: 16px; color: var(--iwb-muted); font-size: var(--iwb-text-sm); }\r
    .iwb-search-empty > div:first-of-type { color: var(--iwb-text); font-weight: 600; }\r
    .iwb-search-empty .iwb-search-examples { display: flex; flex-wrap: wrap; justify-content: center; gap: 6px; margin-top: 6px; }\r
    .iwb-search-example { cursor: pointer; }\r
    .iwb-modal.iwb-budget-modal { width: min(620px, 100%); }\r
    .iwb-budget-body { display: flex; flex-direction: column; gap: 12px; overflow: auto; }\r
    .iwb-budget-stats { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }\r
    .iwb-budget-stat { padding: 9px 10px; border: 1px solid var(--iwb-line); border-radius: 11px; background: var(--iwb-surface-2); }\r
    .iwb-budget-stat-label { font-size: 10px; color: var(--iwb-faint); margin-bottom: 4px; }\r
    .iwb-budget-stat-value { font-size: 15px; font-weight: 700; color: var(--iwb-text); }\r
    .iwb-budget-form { display: flex; flex-direction: column; gap: 9px; }\r
    .iwb-budget-grid3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }\r
    .iwb-budget-grid2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }\r
    .iwb-budget-hint { font-size: 10.5px; color: var(--iwb-faint); line-height: 1.55; }\r
    .iwb-budget-recent { display: flex; flex-direction: column; gap: 6px; }\r
    .iwb-budget-recent-title { font-size: 11px; font-weight: 600; color: var(--iwb-muted); }\r
    .iwb-budget-recent-list { display: flex; flex-direction: column; gap: 4px; max-height: 150px; overflow: auto; }\r
    .iwb-budget-recent-row { display: flex; align-items: center; gap: 8px; padding: 6px 8px; border: 1px solid var(--iwb-line); border-radius: 8px; background: rgba(255,255,255,.02); font-size: 10.5px; }\r
    .iwb-budget-recent-amount { font-weight: 700; color: var(--iwb-text); flex-shrink: 0; }\r
    .iwb-budget-recent-meta { color: var(--iwb-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }\r
    .iwb-confirm-budget { display: flex; flex-direction: column; gap: 6px; padding: 9px 10px; border: 1px solid var(--iwb-line-2); border-radius: 10px; background: var(--iwb-surface-2); flex-shrink: 0; }\r
    .iwb-confirm-budget.warn { border-color: var(--iwb-warn); background: var(--iwb-warn-soft); }\r
    .iwb-confirm-budget.blocked { border-color: var(--iwb-bad); background: var(--iwb-bad-soft); }\r
    .iwb-confirm-budget.muted { opacity: .94; }\r
    .iwb-confirm-budget-head { display: flex; align-items: center; gap: 6px; font-size: 11.5px; font-weight: 700; color: var(--iwb-text); }\r
    .iwb-confirm-budget-msg { font-size: 11px; color: var(--iwb-muted); line-height: 1.5; }\r
    .iwb-confirm-budget-detail { font-size: 10.5px; color: var(--iwb-faint); }\r
    .iwb-confirm-budget-ack { margin-top: 2px; font-size: 11px; }\r
    .iwb-confirm-budget-block { font-size: 10.5px; color: var(--iwb-bad); }\r
    @media (max-width: 720px) {\r
      .iwb-budget-stats, .iwb-budget-grid3 { grid-template-columns: 1fr; }\r
      .iwb-budget-grid2 { grid-template-columns: 1fr; }\r
    }\r
    body:not([data-ds-dark-theme]) .iwb-search-result { background: rgba(9,9,11,.025); }\r
    body:not([data-ds-dark-theme]) .iwb-search-result:hover { background: rgba(9,9,11,.05); }\r
    body:not([data-ds-dark-theme]) .iwb-search-result-cover { background: rgba(9,9,11,.05); }\r
\r
    /* \u5E2E\u52A9\u6C14\u6CE1 */\r
    .iwb-help-wrap { display: inline-flex; align-items: center; vertical-align: middle; flex-shrink: 0; }\r
    .iwb-help-btn { width: 18px; height: 18px; padding: 0; border: 1px solid var(--iwb-line-2); border-radius: 50%; background: transparent; color: var(--iwb-faint); display: inline-flex; align-items: center; justify-content: center; cursor: pointer; transition: color .15s, border-color .15s, background .15s; }\r
    .iwb-help-btn svg { width: 12px; height: 12px; }\r
    .iwb-help-btn:hover, .iwb-help-btn.open, .iwb-help-btn:focus-visible { color: var(--iwb-accent); border-color: var(--iwb-accent); background: var(--iwb-accent-soft); }\r
    .iwb-help-bubble { position: fixed; inset: auto; margin: 0; z-index: 1900; display: flex; flex-direction: column; gap: 6px; padding: 10px 12px; max-height: min(60vh, 360px); overflow-y: auto; border: 1px solid var(--iwb-line-2); border-radius: 10px; background: var(--iwb-surface); color: var(--iwb-text); box-shadow: var(--iwb-shadow); font-size: 12px; line-height: 1.6; text-align: left; }\r
    .iwb-help-title { font-size: 12px; font-weight: 650; color: var(--iwb-text); }\r
    .iwb-help-body { display: flex; flex-direction: column; gap: 4px; color: var(--iwb-muted); }\r
    .iwb-help-body p { margin: 0; }\r
\r
    /* \u89D2\u8272\u5E93\u9875\u9762\uFF1A\u653E\u5BBD\u7559\u767D\u3001\u4FEE\u590D\u6587\u5B57\u622A\u65AD\u3001\u5206\u533A\u5361\u7247 */\r
    .iwb-role-panel-title-row,\r
    .iwb-role-create-card-title-row,\r
    .iwb-section-title-row { display: inline-flex; align-items: center; gap: 6px; min-width: 0; }\r
    .iwb-section-head-left { display: flex; align-items: center; flex-wrap: wrap; gap: 6px 8px; min-width: 0; }\r
    .iwb-role-section .iwb-section-head { padding: 0; align-items: center; }\r
    .iwb-role-section .iwb-section-sub { margin-left: 2px; }\r
    .iwb-role-panel-body:not(.iwb-role-create-body) { padding: 16px 20px 24px; gap: 14px; }\r
    .iwb-role-panel-body:not(.iwb-role-create-body) > * { width: 100%; max-width: 1040px; margin-left: auto; margin-right: auto; }\r
    .iwb-role-panel-body > .iwb-role-section { padding: 14px 16px; border: 1px solid var(--iwb-line); border-radius: var(--iwb-radius-xl); background: var(--iwb-surface-2); gap: 10px; }\r
    .iwb-role-panel-body > .iwb-role-advanced { padding: 10px 12px; }\r
    .iwb-role-panel .iwb-foot-hint,\r
    .iwb-role-panel .iwb-field-hint { font-size: 11.5px; line-height: 1.6; color: var(--iwb-muted); overflow-wrap: anywhere; }\r
    .iwb-role-panel .iwb-field-label { font-size: 12px; }\r
    .iwb-field-label-row { display: inline-flex; align-items: center; gap: 6px; }\r
    .iwb-role-advanced-summary { line-height: 1.5; }\r
    .iwb-role-advanced-summary .iwb-help-wrap { margin-left: 6px; vertical-align: -3px; }\r
    .iwb-role-appearance-section .iwb-role-appearance-textarea { min-height: 112px; line-height: 1.65; resize: vertical; }\r
    .iwb-role-assist-head { display: flex; align-items: center; gap: 6px; }\r
    .iwb-role-assist-title { font-size: var(--iwb-text-xs); font-weight: 600; color: var(--iwb-muted); }\r
    .iwb-role-extra-field { gap: 6px; }\r
    .iwb-role-panel .iwb-ref-grid { grid-template-columns: repeat(auto-fill, minmax(164px, 1fr)); gap: 10px; }\r
    .iwb-role-ref-name-row { display: flex; align-items: flex-start; justify-content: space-between; gap: 6px; min-width: 0; }\r
    .iwb-role-ref .iwb-ref-name { flex: 1; min-width: 0; white-space: normal; overflow: visible; text-overflow: clip; word-break: break-word; line-height: 1.4; font-size: var(--iwb-text-sm); font-weight: 500; }\r
    .iwb-role-panel .iwb-input.small.iwb-role-upload-type,\r
    .iwb-role-panel .iwb-role-ref .iwb-input.small.iwb-role-ref-type-select { height: 30px; padding: 0 8px; font-size: var(--iwb-text-xs); line-height: normal; }\r
    .iwb-role-panel .iwb-input.small.iwb-role-upload-type { width: auto; min-width: 88px; }\r
    .iwb-role-panel .iwb-role-ref .iwb-input.small.iwb-role-ref-type-select { width: 100%; min-width: 0; }\r
    .iwb-role-ref-actions { gap: 5px; flex-wrap: wrap; }\r
    .iwb-role-ref-actions .iwb-btn { height: 24px; padding: 0 7px; }\r
    .iwb-role-layout .iwb-prompt-footer:not(.iwb-role-create-footer) { align-items: center; }\r
    .iwb-role-layout .iwb-prompt-footer:not(.iwb-role-create-footer) > * { width: 100%; max-width: 1040px; }\r
    .iwb-role-layout .iwb-prompt-footer .iwb-foot-hint { white-space: normal; word-break: break-word; line-height: 1.55; }\r
    @container (max-width: 720px) {\r
      .iwb-role-panel-head { padding-left: 14px; padding-right: 14px; }\r
      .iwb-role-panel-body:not(.iwb-role-create-body) { padding: 12px 14px 18px; }\r
    }\r
\r
    @media (prefers-reduced-motion: reduce) {\r
      .iwb-root *, .iwb-root *::before, .iwb-root *::after,\r
      .iwb-toolcard *, .iwb-toolcard *::before, .iwb-toolcard *::after,\r
      .iwb-settings-page *, .iwb-settings-page *::before, .iwb-settings-page *::after,\r
      .iwb-global-toast {\r
        animation-duration: .01ms !important;\r
        animation-iteration-count: 1 !important;\r
        transition-duration: .01ms !important;\r
        scroll-behavior: auto !important;\r
      }\r
      .iwb-root .iwb-spinner, .iwb-toolcard .iwb-spinner, .iwb-settings-page .iwb-spinner { animation: none; }\r
    }\r
    `;

// src/client/shared/styles.js
function injectStyles() {
  const id = "dsh-image-workbench-styles";
  let style = document.getElementById(id);
  if (!style) {
    style = document.createElement("style");
    style.id = id;
    style.setAttribute("data-plugin", "dsh-image-workbench");
    document.head.appendChild(style);
  }
  style.textContent = styles_default;
  return function() {
    const el = document.getElementById(id);
    if (el && el.parentNode) el.parentNode.removeChild(el);
  };
}

// src/client/workbench/ImageWorkbenchSettings.js
function ImageWorkbenchSettings() {
  const ws = useWorkbenchSettings({ active: true });
  const {
    config,
    providers,
    draft,
    desc,
    defs,
    configKeys,
    providerId,
    storageDraft: storage,
    stats,
    loading,
    error,
    configWarning,
    dataWarnings,
    modelResult,
    storageResult,
    busy,
    historyDays,
    setHistoryDays,
    tasksDays,
    setTasksDays,
    retentionArmed,
    setRetentionArmed,
    updateDraft,
    updateConfigValue,
    switchProvider,
    saveModel,
    testModel,
    updateStorage,
    saveStorage,
    runRetentionCleanup
  } = ws;
  const backupRef = useRef(null);
  const [showPreferences, setShowPreferences] = useState(false);
  const result = storageResult || modelResult;
  const load = ws.load;
  const exportBackup = function() {
    return ws.exportBackup(true);
  };
  const importBackup = ws.importBackupFile;
  const stateOptions = ws.stateData && ws.stateData.options || {};
  const promptAssist = stateOptions.promptAssist || null;
  const roleAssist = stateOptions.roleAssist || null;
  const visionAssist = stateOptions.visionAssist || null;
  const creativeSkills = Array.isArray(stateOptions.creativeSkills) ? stateOptions.creativeSkills : [];
  const testConnection = function() {
    return testModel(false);
  };
  if (loading && !draft) {
    return h("div", { className: "iwb-settings-page" }, h("div", { className: "iwb-settings-loading" }, [h("span", { key: "s", className: "iwb-spinner" }), "\u8BFB\u53D6\u914D\u7F6E\u4E2D\u2026"]));
  }
  if (error && !draft) {
    return h("div", { className: "iwb-settings-page" }, h("div", { className: "iwb-error-banner" }, [
      h("span", { key: "t" }, "\u8BFB\u53D6\u914D\u7F6E\u5931\u8D25\uFF1A" + error),
      h("button", { key: "b", type: "button", className: "iwb-btn small", onClick: load }, "\u91CD\u8BD5")
    ]));
  }
  return h("div", { className: "iwb-settings-page" }, [
    configWarning ? h("div", { key: "config-warning", className: "iwb-error-banner" }, configWarning) : null,
    dataWarnings && dataWarnings.length ? h("div", { key: "data-warnings", className: "iwb-error-banner" }, dataWarnings.join("\uFF1B")) : null,
    h(BudgetSettingsCard, { key: "budget" }),
    h("section", { key: "preferences", className: "iwb-settings-card" }, [
      h("div", { key: "h", className: "iwb-settings-card-head" }, [
        h("div", { key: "t", className: "iwb-settings-card-title" }, [h(Icon, { key: "i", name: "gear", size: 15 }), "\u5168\u5C40\u521B\u4F5C\u504F\u597D"]),
        h("span", { key: "s", className: "iwb-settings-card-sub" }, "\u8DE8\u9879\u76EE / \u8DE8\u4F1A\u8BDD")
      ]),
      h("div", { key: "body", className: "iwb-settings-card-body" }, [
        h("div", { key: "hint", className: "iwb-settings-hint" }, "\u9ED8\u8BA4\u753B\u98CE\u3001\u907F\u514D\u5143\u7D20\u3001\u5149\u7EBF / \u8272\u5F69\u504F\u597D\u4E0E\u8D1F\u9762\u53CD\u9988\u4F1A\u8FDB\u5165\u63D0\u793A\u8BCD\u4F18\u5316\u3001\u7075\u611F\u95EE\u7B54\u548C Agent \u4E0A\u4E0B\u6587\uFF1B\u4E0D\u4F1A\u5199\u5165\u9879\u76EE Style Bible\u3002"),
        h("div", { key: "actions", className: "iwb-settings-actions" }, [
          h("button", { key: "open", type: "button", className: "iwb-btn small", onClick: function() {
            setShowPreferences(true);
          } }, "\u7F16\u8F91\u5168\u5C40\u521B\u4F5C\u504F\u597D")
        ])
      ])
    ]),
    result ? h("div", { key: "result", className: cx("iwb-settings-msg", result.ok ? "ok" : "bad") }, result.message) : null,
    h("section", { key: "model", className: "iwb-settings-card" }, [
      h("div", { key: "h", className: "iwb-settings-card-head" }, [
        h("div", { key: "t", className: "iwb-settings-card-title" }, [h(Icon, { key: "i", name: "sparkles", size: 15 }), "\u6A21\u578B\u670D\u52A1"]),
        h("span", { key: "s", className: "iwb-settings-card-sub" }, draft && draft.hasKey ? "Key " + (draft.keyHint || "\u5DF2\u4FDD\u5B58") : "\u672A\u914D\u7F6E Key")
      ]),
      h("div", { key: "body", className: "iwb-settings-card-body" }, [
        h(
          Field,
          { key: "provider", label: "\u751F\u56FE Provider" },
          h("select", {
            className: "iwb-input",
            value: providerId,
            onChange: function(e) {
              switchProvider(e.target.value);
            }
          }, providers.map(function(p) {
            return h("option", { key: p.id, value: p.id }, p.label || p.id);
          }))
        ),
        draft ? h(
          Field,
          { key: "key", label: "API Key", hint: draft.hasKey ? "\u5DF2\u4FDD\u5B58\uFF1B\u7559\u7A7A\u4E0D\u4FEE\u6539\u3002\u6765\u6E90\uFF1A" + (draft.keySource || "\u672C\u5730") : "\u8FD8\u6CA1\u6709\u914D\u7F6E Key" },
          h("div", { key: "krow", className: "iwb-settings-inline" }, [
            h("input", {
              key: "i",
              type: "password",
              className: "iwb-input",
              value: draft.apiKey || "",
              placeholder: draft.hasKey ? "\u5DF2\u4FDD\u5B58\uFF0C\u7559\u7A7A\u4E0D\u4FEE\u6539" : "\u8F93\u5165 API Key",
              onChange: function(e) {
                updateDraft({ apiKey: e.target.value, clearKey: false });
              }
            }),
            draft.hasKey ? h("button", {
              key: "c",
              type: "button",
              className: cx("iwb-btn small", draft.clearKey && "danger"),
              onClick: function() {
                updateDraft({ clearKey: !draft.clearKey, apiKey: "" });
              }
            }, draft.clearKey ? "\u5C06\u6E05\u9664" : "\u6E05\u9664 Key") : null
          ])
        ) : null,
        draft && configKeys.length ? h("div", { key: "fields", className: "iwb-settings-grid2" }, configKeys.map(function(key) {
          const value = (draft.configValues || {})[key];
          const def = defs[key];
          if (typeof def === "boolean") {
            return h("label", { key, className: "iwb-settings-check" }, [
              h("input", { type: "checkbox", checked: !!value, onChange: function(e) {
                updateConfigValue(key, e.target.checked);
              } }),
              key
            ]);
          }
          if (def && typeof def === "object") return null;
          return h(Field, { key, label: key }, h("input", {
            type: typeof def === "number" ? "number" : "text",
            className: "iwb-input",
            value: value === void 0 || value === null ? "" : String(value),
            onChange: function(e) {
              updateConfigValue(key, typeof def === "number" ? Number(e.target.value) : e.target.value);
            }
          }));
        })) : null,
        draft ? h("div", { key: "defaults", className: "iwb-settings-grid2" }, [
          h(Field, { key: "aspect", label: "\u9ED8\u8BA4\u753B\u5E45" }, h(
            "select",
            { className: "iwb-input", value: draft.aspect, onChange: function(e) {
              updateDraft({ aspect: e.target.value });
            } },
            (desc && desc.capabilities && desc.capabilities.aspects ? desc.capabilities.aspects : ASPECTS).map(function(a) {
              return h("option", { key: a, value: a }, a);
            })
          )),
          h(Field, { key: "res", label: "\u9ED8\u8BA4\u5206\u8FA8\u7387" }, h(
            "select",
            { className: "iwb-input", value: draft.resolution, onChange: function(e) {
              updateDraft({ resolution: e.target.value });
            } },
            (desc && desc.capabilities && desc.capabilities.resolutions ? desc.capabilities.resolutions : RESOLUTIONS).map(function(r) {
              return h("option", { key: r, value: r }, r);
            })
          ))
        ]) : null,
        draft ? h("label", { key: "confirm", className: "iwb-settings-check" }, [
          h("input", { type: "checkbox", checked: !!draft.agentConfirmBeforeGenerate, onChange: function(e) {
            updateDraft({ agentConfirmBeforeGenerate: e.target.checked });
          } }),
          "Agent \u751F\u56FE\u4E8C\u6B21\u786E\u8BA4\uFF08\u9ED8\u8BA4\u5F00\u542F\uFF1B\u8C03\u7528\u6A21\u578B\u524D\u5F39\u51FA\u539F\u751F\u786E\u8BA4 / \u63D0\u793A\u8BCD\u786E\u8BA4\uFF09"
        ]) : null,
        draft ? h("label", { key: "auto-review", className: "iwb-settings-check" }, [
          h("input", { type: "checkbox", checked: !!draft.autoReviewAfterGenerate, onChange: function(e) {
            updateDraft({ autoReviewAfterGenerate: e.target.checked });
          } }),
          "\u751F\u6210\u540E\u81EA\u52A8 AI \u8BC4\u56FE\uFF08\u4F7F\u7528 DSH \u89C6\u89C9\u6A21\u578B\uFF1B\u4E0D\u8C03\u7528\u751F\u56FE\u6A21\u578B\uFF0C\u9ED8\u8BA4\u5173\u95ED\uFF09"
        ]) : null,
        promptAssist ? h("div", { key: "assist", className: "iwb-settings-hint" }, promptAssist.available ? "\u63D0\u793A\u8BCD AI \u4F18\u5316\u4F7F\u7528 DSH \u5BF9\u8BDD\u6A21\u578B\uFF1A" + (promptAssist.model || "\u5F53\u524D\u6A21\u578B") : "\u63D0\u793A\u8BCD AI \u4F18\u5316\u5F53\u524D\u4E0D\u53EF\u7528\uFF08DSH \u672A\u9009\u62E9\u5BF9\u8BDD\u6A21\u578B\uFF09") : null,
        roleAssist ? h("div", { key: "role-assist-status", className: "iwb-settings-hint" }, roleAssist.available ? "\u89D2\u8272 AI \u52A9\u624B\u4F7F\u7528 DSH \u5BF9\u8BDD\u6A21\u578B\uFF1A" + (roleAssist.model || "\u5F53\u524D\u6A21\u578B") + (roleAssist.visionAvailable ? " \xB7 \u652F\u6301\u7ED3\u5408\u53C2\u8003\u56FE\u8BC6\u522B" : " \xB7 " + (roleAssist.visionReason || "\u5F53\u524D\u6A21\u578B\u4E0D\u652F\u6301\u56FE\u7247\u8BC6\u522B\uFF0C\u53EF\u4F7F\u7528 AI \u5E2E\u5199 / \u6DA6\u8272")) : "\u89D2\u8272 AI \u52A9\u624B\u5F53\u524D\u4E0D\u53EF\u7528\uFF08DSH \u672A\u9009\u62E9\u5BF9\u8BDD\u6A21\u578B\uFF09") : null,
        visionAssist ? h("div", { key: "vision-assist-status", className: "iwb-settings-hint" }, visionAssist.available ? visionAssist.visionAvailable ? "AI \u8BC4\u56FE / \u53C2\u8003\u56FE\u7406\u89E3\u53EF\u7528\uFF1A" + (visionAssist.model || "\u5F53\u524D\u5BF9\u8BDD\u6A21\u578B") : "AI \u8BC4\u56FE / \u53C2\u8003\u56FE\u7406\u89E3\u4E0D\u53EF\u7528\uFF1A" + (visionAssist.visionReason || "\u5F53\u524D\u5BF9\u8BDD\u6A21\u578B\u4E0D\u652F\u6301\u56FE\u7247\u8F93\u5165") : "AI \u8BC4\u56FE / \u53C2\u8003\u56FE\u7406\u89E3\u4E0D\u53EF\u7528\uFF1ADSH \u672A\u9009\u62E9\u5BF9\u8BDD\u6A21\u578B") : null,
        creativeSkills.length ? h("div", { key: "skills-status", className: "iwb-settings-hint" }, "DSH \u521B\u4F5C Skills \u5DF2\u6CE8\u518C\uFF1A" + creativeSkills.map(function(s) {
          return s.name;
        }).join(" \xB7 ")) : null,
        h("div", { key: "actions", className: "iwb-settings-actions" }, [
          h("button", { key: "save", type: "button", className: "iwb-btn primary small", disabled: !!busy, onClick: saveModel }, busy === "model" ? "\u4FDD\u5B58\u4E2D\u2026" : "\u4FDD\u5B58\u6A21\u578B\u914D\u7F6E"),
          h("button", { key: "test", type: "button", className: "iwb-btn small", disabled: !!busy, onClick: testConnection }, busy === "test" ? "\u6821\u9A8C\u4E2D\u2026" : "\u6D4B\u8BD5\u8FDE\u63A5")
        ])
      ])
    ]),
    h("section", { key: "storage", className: "iwb-settings-card" }, [
      h("div", { key: "h", className: "iwb-settings-card-head" }, [
        h("div", { key: "t", className: "iwb-settings-card-title" }, [h(Icon, { key: "i", name: "folder", size: 15 }), "\u5B58\u50A8\u4F4D\u7F6E"]),
        h("span", { key: "s", className: "iwb-settings-card-sub" }, storage ? storageSourceLabel(storage.current) : "")
      ]),
      h("div", { key: "body", className: "iwb-settings-card-body" }, [
        storage ? h("div", { key: "fields", className: "iwb-settings-grid2" }, [
          h(Field, { key: "root", label: "\u6570\u636E\u6839\u76EE\u5F55", hint: "\u9ED8\u8BA4 " + (storage.defaultRoot || "") }, h("input", {
            type: "text",
            className: "iwb-input",
            value: storage.root || "",
            onChange: function(e) {
              updateStorage("root", e.target.value);
            }
          })),
          h(Field, { key: "lib", label: "\u7D20\u6750\u5E93\u76EE\u5F55\uFF08\u53EF\u9009\uFF09" }, h("input", {
            type: "text",
            className: "iwb-input",
            value: storage.libraryDir || "",
            placeholder: "\u7559\u7A7A\u8DDF\u968F\u6839\u76EE\u5F55",
            onChange: function(e) {
              updateStorage("libraryDir", e.target.value);
            }
          })),
          h(Field, { key: "out", label: "\u8F93\u51FA\u76EE\u5F55\uFF08\u53EF\u9009\uFF09" }, h("input", {
            type: "text",
            className: "iwb-input",
            value: storage.outputsDir || "",
            placeholder: "\u7559\u7A7A\u8DDF\u968F\u6839\u76EE\u5F55",
            onChange: function(e) {
              updateStorage("outputsDir", e.target.value);
            }
          }))
        ]) : null,
        storage ? h("label", { key: "migrate", className: "iwb-settings-check" }, [
          h("input", { type: "checkbox", checked: !!storage.migrate, onChange: function(e) {
            updateStorage("migrate", e.target.checked);
          } }),
          "\u8FC1\u79FB\u73B0\u6709\u6570\u636E\u5230\u65B0\u4F4D\u7F6E\uFF08copy \u2192 \u6821\u9A8C \u2192 \u5207\u6362\u6307\u9488 \u2192 \u5220\u9664\u65E7\u6570\u636E\uFF09"
        ]) : null,
        stats ? h("div", { key: "stats", className: "iwb-settings-hint" }, "\u5F53\u524D\u5360\u7528\uFF1A" + formatBytes(stats.totalBytes || stats.bytes || 0) + (stats.files ? " \xB7 " + stats.files + " \u4E2A\u6587\u4EF6" : "")) : null,
        h("div", { key: "actions", className: "iwb-settings-actions" }, [
          h("button", { key: "save", type: "button", className: "iwb-btn primary small", disabled: !!busy || !storage || !storage.current || !storage.current.controllable, onClick: saveStorage }, busy === "storage" ? "\u4FDD\u5B58\u4E2D\u2026" : "\u4FDD\u5B58\u5B58\u50A8\u4F4D\u7F6E"),
          h("button", { key: "export", type: "button", className: "iwb-btn small", disabled: !!busy, onClick: exportBackup }, busy === "backup" ? "\u5BFC\u51FA\u4E2D\u2026" : "\u5BFC\u51FA\u5B8C\u6574\u5907\u4EFD"),
          h("button", { key: "import", type: "button", className: "iwb-btn small", disabled: !!busy, onClick: function() {
            if (backupRef.current) backupRef.current.click();
          } }, busy === "import" ? "\u5BFC\u5165\u4E2D\u2026" : "\u5BFC\u5165\u5907\u4EFD"),
          h("input", {
            key: "file",
            ref: backupRef,
            type: "file",
            accept: ".zip,application/zip",
            style: { display: "none" },
            onChange: function(e) {
              const file = e.target.files && e.target.files[0];
              e.target.value = "";
              if (file) importBackup(file);
            }
          })
        ]),
        h("div", { key: "retention", className: "iwb-settings-actions" }, [
          h("label", { key: "h", className: "iwb-settings-check" }, [
            h("span", { key: "l" }, "\u5386\u53F2\u4FDD\u7559\u5929\u6570"),
            h("input", {
              key: "i",
              type: "number",
              min: 1,
              max: 3650,
              className: "iwb-input",
              style: { width: 100 },
              value: historyDays,
              placeholder: "\u4E0D\u6E05\u7406",
              onChange: function(e) {
                setHistoryDays(e.target.value);
                setRetentionArmed(false);
              }
            })
          ]),
          h("label", { key: "t", className: "iwb-settings-check" }, [
            h("span", { key: "l" }, "\u4EFB\u52A1\u4FDD\u7559\u5929\u6570"),
            h("input", {
              key: "i",
              type: "number",
              min: 1,
              max: 3650,
              className: "iwb-input",
              style: { width: 100 },
              value: tasksDays,
              placeholder: "\u4E0D\u6E05\u7406",
              onChange: function(e) {
                setTasksDays(e.target.value);
                setRetentionArmed(false);
              }
            })
          ]),
          h("button", {
            key: "go",
            type: "button",
            className: cx("iwb-btn small", retentionArmed && "danger confirm"),
            disabled: !!busy,
            onClick: runRetentionCleanup
          }, busy === "retention" ? "\u6E05\u7406\u4E2D\u2026" : retentionArmed ? "\u786E\u8BA4\u6E05\u7406\u65E7\u5386\u53F2/\u4EFB\u52A1" : "\u6E05\u7406\u65E7\u5386\u53F2/\u4EFB\u52A1")
        ]),
        storage && !storage.current.controllable ? h("div", { key: "ro", className: "iwb-settings-hint" }, "\u5F53\u524D\u5B58\u50A8\u4F4D\u7F6E\u7531\u73AF\u5883\u53D8\u91CF\u6216\u6D4B\u8BD5\u6A21\u5F0F\u56FA\u5B9A\uFF0C\u65E0\u6CD5\u5728\u754C\u9762\u4FEE\u6539\u3002") : null
      ])
    ]),
    showPreferences ? h(PreferencesModal, {
      key: "preferences",
      open: true,
      onClose: function() {
        setShowPreferences(false);
      }
    }) : null
  ]);
}

// src/client/shared/prompt-display.js
function PromptExecutionList(props) {
  const source = Array.isArray(props.prompts) ? props.prompts : [];
  const items = source.length ? source : [{
    prompt: props.prompt || "",
    fullPrompt: props.fullPrompt || "",
    apiPrompt: props.apiPrompt || "",
    compacted: props.compacted === true
  }];
  return h("div", { className: "iwb-prompt-exec-list" }, items.map(function(p, i) {
    const actual = p.apiPrompt || p.fullPrompt || p.prompt || "";
    const full = p.fullPrompt || actual;
    const showFull = !!full && full !== actual;
    const title = p.title || (items.length > 1 ? "\u63D0\u793A\u8BCD " + (i + 1) : "");
    return h("div", { key: i, className: "iwb-prompt-exec-block" }, [
      title || p.compacted ? h("div", { key: "t", className: "iwb-prompt-exec-title" }, [
        h("span", { key: "l" }, title || "\u5B9E\u9645\u53D1\u9001\u7ED9\u6A21\u578B\u7684\u63D0\u793A\u8BCD"),
        p.compacted ? h("span", { key: "c", className: "iwb-pill" }, "\u5DF2\u538B\u7F29") : null
      ]) : null,
      !title ? h("div", { key: "l", className: "iwb-prompt-exec-label" }, "\u5B9E\u9645\u53D1\u9001\u7ED9\u6A21\u578B\u7684\u63D0\u793A\u8BCD") : null,
      h("pre", { key: "p", className: "iwb-prompt-pre iwb-prompt-exec-pre" }, actual || "\uFF08\u7A7A\uFF09"),
      showFull ? h("details", { key: "d", className: "iwb-prompt-exec-details" }, [
        h("summary", { key: "s" }, "\u5B8C\u6574\u63D0\u793A\u8BCD\uFF08\u538B\u7F29\u524D\uFF09"),
        h("pre", { key: "f", className: "iwb-prompt-pre" }, full)
      ]) : null
    ]);
  }));
}
function PromptRefsList(props) {
  const refs = Array.isArray(props.refs) ? props.refs : [];
  if (!refs.length) return null;
  return h("div", { className: "iwb-confirm-refs" }, [
    h("span", { key: "l", className: "iwb-confirm-refs-label" }, "\u53C2\u8003\u56FE"),
    h("div", { key: "list", className: "iwb-confirm-refs-list" }, refs.map(function(r, i) {
      const label = r && (r.label || r.name || r.description) || "\u53C2\u8003\u56FE " + (i + 1);
      const roleKey = r && r.role;
      const role = roleKey && roleKey !== "extra" && roleKey !== "character" ? " \xB7 " + (SLOT_DEFS[roleKey] ? SLOT_DEFS[roleKey].label : roleKey) : "";
      return h("span", { key: i, className: "iwb-confirm-ref-chip", title: r && r.description || "" }, label + role);
    }))
  ]);
}

// src/client/modals/GenerateConfirmModal.js
function moneyText2(n) {
  const v = Number(n);
  return Number.isFinite(v) ? v.toFixed(2) : "0.00";
}
function GenerateConfirmModal(props) {
  const request = props.request;
  const busy = !!props.busy;
  const error = props.error || "";
  const dialogRef = useRef(null);
  const [budgetAck, setBudgetAck] = useState(false);
  useEffect(function() {
    setBudgetAck(false);
  }, [request]);
  useDialogA11y(!!request, function() {
    if (!busy && props.onCancel) props.onCancel();
  }, dialogRef);
  if (!request) return null;
  const preview = request.preview || {};
  const budget = request.budget || null;
  const budgetBlocked = !!(budget && budget.blocked);
  const budgetNeedsAck = !!(budget && budget.requiresConfirmation && !budget.blocked);
  const canConfirm = !busy && !budgetBlocked && (!budgetNeedsAck || budgetAck);
  const items = Array.isArray(preview.prompts) && preview.prompts.length ? preview.prompts : [preview];
  const refs = Array.isArray(preview.refs) ? preview.refs : items[0] && Array.isArray(items[0].refs) ? items[0].refs : [];
  const chips = [];
  if (preview.provider || preview.model) chips.push((preview.provider || "\u751F\u56FE\u6A21\u578B") + (preview.model ? " \xB7 " + preview.model : ""));
  if (preview.aspect) chips.push("\u753B\u5E45 " + preview.aspect);
  if (preview.resolution) chips.push("\u5206\u8FA8\u7387 " + preview.resolution);
  if (preview.count) chips.push(String(preview.count) + " \u5F20");
  if (preview.outputFormat) chips.push(String(preview.outputFormat).toUpperCase());
  if (preview.background === "transparent") chips.push("\u900F\u660E\u80CC\u666F");
  else if (preview.background === "opaque") chips.push("\u7EAF\u8272\u80CC\u666F");
  if (preview.watermark === false) chips.push("\u65E0\u6C34\u5370");
  const cost = preview.cost || (budget && budget.known ? { known: true, amount: budget.amount, currency: budget.currency } : null);
  if (cost && cost.known) chips.push("\u9884\u8BA1 " + moneyText2(cost.amount) + " " + (cost.currency || ""));
  return h("div", {
    className: "iwb-modal-overlay",
    onMouseDown: function(e) {
      if (e.target === e.currentTarget && !busy) props.onCancel();
    }
  }, h("div", {
    className: "iwb-modal iwb-confirm-modal",
    ref: dialogRef,
    tabIndex: -1,
    role: "dialog",
    "aria-modal": true,
    "aria-labelledby": "iwb-confirm-title"
  }, [
    h("div", { key: "head", className: "iwb-modal-head" }, [
      h("div", { key: "t" }, [
        h("div", { key: "a", id: "iwb-confirm-title", className: "iwb-modal-title" }, request.title || "\u786E\u8BA4\u672C\u6B21\u751F\u6210"),
        h("div", { key: "b", className: "iwb-modal-sub" }, request.subtitle || "\u8BF7\u6838\u5BF9\u672C\u6B21\u6267\u884C\u7684\u63D0\u793A\u8BCD\u4E0E\u53C2\u6570\uFF0C\u786E\u8BA4\u540E\u624D\u4F1A\u63D0\u4EA4\u4EFB\u52A1")
      ]),
      h("button", { key: "x", type: "button", className: "iwb-icon-btn", "aria-label": "\u5173\u95ED\u786E\u8BA4", disabled: busy, onClick: props.onCancel, title: "\u5173\u95ED" }, h(Icon, { name: "x", size: 18 }))
    ]),
    h("div", { key: "body", className: "iwb-modal-body iwb-confirm-body" }, [
      chips.length ? h("div", { key: "meta", className: "iwb-confirm-chips" }, chips.map(function(c, i) {
        return h("span", { key: i, className: "iwb-confirm-chip" }, c);
      })) : null,
      h("div", { key: "prompts", className: "iwb-confirm-prompts" }, h(PromptExecutionList, {
        prompts: preview.prompts,
        prompt: preview.prompt,
        fullPrompt: preview.fullPrompt,
        apiPrompt: preview.apiPrompt,
        compacted: preview.compacted
      })),
      h(PromptRefsList, { key: "refs", refs }),
      budget ? h("div", {
        key: "budget",
        className: cx("iwb-confirm-budget", budgetBlocked && "blocked", budgetNeedsAck && "warn", budget.status === "unknown" && "muted")
      }, [
        h("div", { key: "h", className: "iwb-confirm-budget-head" }, [
          h(Icon, { key: "i", name: budgetBlocked || budgetNeedsAck ? "gear" : "sparkles", size: 13 }),
          h("span", { key: "t" }, budgetBlocked ? "\u9884\u7B97\u62E6\u622A" : budgetNeedsAck ? "\u8D85\u51FA\u9884\u7B97" : budget.status === "unknown" ? "\u9884\u7B97\u63D0\u793A" : "\u9884\u8BA1\u8D39\u7528")
        ]),
        h("div", { key: "m", className: "iwb-confirm-budget-msg" }, budget.message || ""),
        budget.known ? h("div", { key: "d", className: "iwb-confirm-budget-detail" }, [
          "\u672C\u6B21 " + moneyText2(budget.amount) + " " + budget.currency,
          budget.limits && budget.limits.sessionLimit > 0 ? " \xB7 \u4F1A\u8BDD\u5DF2\u7528 " + moneyText2(budget.spent && budget.spent.session) + " / \u4E0A\u9650 " + moneyText2(budget.limits.sessionLimit) : "",
          budget.limits && budget.limits.projectLimit > 0 ? " \xB7 \u9879\u76EE\u5DF2\u7528 " + moneyText2(budget.spent && budget.spent.project) + " / \u4E0A\u9650 " + moneyText2(budget.limits.projectLimit) : "",
          budget.limits && budget.limits.requestLimit > 0 ? " \xB7 \u5355\u6B21\u4E0A\u9650 " + moneyText2(budget.limits.requestLimit) : ""
        ].join("")) : null,
        budgetNeedsAck ? h("label", { key: "ack", className: "iwb-check-row iwb-confirm-budget-ack" }, [
          h("input", { key: "i", type: "checkbox", checked: budgetAck, onChange: function(e) {
            setBudgetAck(e.target.checked);
          } }),
          h("span", { key: "t" }, "\u6211\u5DF2\u77E5\u6653\u672C\u6B21\u9884\u8BA1\u8D85\u51FA\u9884\u7B97\uFF0C\u4ECD\u8981\u751F\u6210")
        ]) : null,
        budgetBlocked ? h("div", { key: "b", className: "iwb-confirm-budget-block" }, "\u8BF7\u5148\u5728\u9884\u7B97\u8BBE\u7F6E\u4E2D\u63D0\u9AD8\u4E0A\u9650\uFF0C\u6216\u51CF\u5C11\u5F20\u6570 / \u964D\u4F4E\u5206\u8FA8\u7387\u540E\u91CD\u8BD5\u3002") : null
      ]) : null,
      error ? h("div", { key: "err", className: "iwb-validation" }, error) : null,
      h("div", { key: "note", className: "iwb-confirm-note" }, request.note || "\u786E\u8BA4\u540E\u4F1A\u63D0\u4EA4\u4EFB\u52A1\u5E76\u8C03\u7528\u6A21\u578B\uFF0C\u53EF\u80FD\u4EA7\u751F\u8D39\u7528\u3002")
    ]),
    h("div", { key: "foot", className: "iwb-modal-foot" }, [
      h("div", { key: "hint", className: "iwb-foot-note" }, budgetBlocked ? "\u5DF2\u8D85\u8FC7\u9884\u7B97\u4E0A\u9650\uFF0C\u672C\u6B21\u4E0D\u4F1A\u63D0\u4EA4" : "\u63D0\u793A\u8BCD\u4E0E\u53C2\u6570\u5DF2\u9501\u5B9A\uFF1B\u53D6\u6D88\u4E0D\u4F1A\u53D1\u8D77\u751F\u6210"),
      h("div", { key: "actions", className: "iwb-row" }, [
        h("button", { key: "cancel", type: "button", className: "iwb-btn", disabled: busy, onClick: props.onCancel }, busy ? "\u63D0\u4EA4\u4E2D\u2026" : "\u53D6\u6D88"),
        h("button", {
          key: "ok",
          type: "button",
          className: "iwb-btn primary",
          disabled: !canConfirm,
          onClick: function() {
            props.onConfirm({ budgetOverride: !!(budgetNeedsAck && budgetAck) });
          }
        }, [
          busy ? h("span", { key: "s", className: "iwb-spinner" }) : null,
          busy ? "\u63D0\u4EA4\u4E2D\u2026" : request.confirmLabel || "\u786E\u8BA4\u5E76\u751F\u6210"
        ])
      ])
    ])
  ]));
}

// src/client/shared/paths.js
function libraryFilePath(entry, file) {
  const f = file || entry.cover || entry.images && entry.images[0] && entry.images[0].file || "";
  return API + "/file?lib=" + encodeURIComponent(entry.category) + "&id=" + encodeURIComponent(entry.id) + "&f=" + encodeURIComponent(f);
}
function libraryPath(entry) {
  return libraryFilePath(entry, entry.cover || entry.images && entry.images[0] && entry.images[0].file || "");
}
function libraryKey(entry) {
  return entry.category + ":" + entry.id;
}
function historyImagePath(id, index) {
  return API + "/file?h=" + encodeURIComponent(id) + "&i=" + (index || 0);
}
function roleRefPath(roleId, refId) {
  return API + "/file?role=" + encodeURIComponent(roleId) + "&ref=" + encodeURIComponent(refId);
}
function historyResourceAddress(historyId, index) {
  return "dsh-resource://image-workbench/history/" + encodeURIComponent(String(historyId || "")) + "/" + (Number(index) || 0);
}

// src/client/workbench/HistoryModals.js
function SaveHistoryAssetModal(props) {
  const record = props.record;
  const onClose = props.onClose;
  const toast = props.toast;
  const onSaved = props.onSaved;
  const [category, setCategory] = useState("outfits");
  const [name2, setName] = useState(String(record && record.prompt || "\u751F\u6210\u7ED3\u679C").trim().slice(0, 40) || "\u751F\u6210\u7ED3\u679C");
  const [tags, setTags] = useState("");
  const [description, setDescription] = useState(String(record && record.prompt || ""));
  const [busy, setBusy] = useState(false);
  const dialogRef = useRef(null);
  useDialogA11y(true, onClose, dialogRef);
  async function submit() {
    if (busy || !record) return;
    setBusy(true);
    try {
      const res = await apiPost("/history/" + encodeURIComponent(record.id) + "/library", {
        category,
        name: String(name2 || "").trim() || "\u751F\u6210\u7ED3\u679C",
        tags,
        description
      });
      if (onSaved) onSaved(res && res.entry);
      if (toast) toast("\u5DF2\u4FDD\u5B58\u5230\u672C\u5730\u7D20\u6750\u5E93", "success");
      onClose();
    } catch (e) {
      if (toast) toast("\u4FDD\u5B58\u7D20\u6750\u5931\u8D25\uFF1A" + String(e && e.message || e), "error");
    } finally {
      setBusy(false);
    }
  }
  return h("div", {
    className: "iwb-modal-overlay",
    onMouseDown: function(e) {
      if (e.target === e.currentTarget) onClose();
    }
  }, h("div", { className: "iwb-modal", ref: dialogRef, tabIndex: -1, role: "dialog", "aria-modal": true, "aria-labelledby": "iwb-save-asset-title" }, [
    h("div", { key: "head", className: "iwb-modal-head" }, [
      h("div", { key: "t" }, [
        h("div", { key: "a", id: "iwb-save-asset-title", className: "iwb-modal-title" }, "\u5B58\u4E3A\u672C\u5730\u7D20\u6750"),
        h("div", { key: "b", className: "iwb-modal-sub" }, "\u628A\u8FD9\u6761\u751F\u6210\u7ED3\u679C\u4FDD\u5B58\u5230\u7D20\u6750\u5E93\uFF0C\u65B9\u4FBF\u4E4B\u540E\u590D\u7528")
      ]),
      h("button", { key: "x", type: "button", className: "iwb-icon-btn", "aria-label": "\u5173\u95ED\u4FDD\u5B58\u7D20\u6750", onClick: onClose, title: "\u5173\u95ED" }, h(Icon, { name: "x", size: 18 }))
    ]),
    h("div", { key: "body", className: "iwb-modal-body" }, [
      h(
        Field,
        { key: "cat", label: "\u7D20\u6750\u7C7B\u578B" },
        h(
          "select",
          { className: "iwb-input", value: category, onChange: function(e) {
            setCategory(e.target.value);
          } },
          ASSET_SAVE_CATEGORIES.map(function(x) {
            return h("option", { key: x[0], value: x[0] }, x[1]);
          })
        )
      ),
      h(
        Field,
        { key: "name", label: "\u7D20\u6750\u540D\u79F0" },
        h("input", { type: "text", className: "iwb-input", value: name2, onChange: function(e) {
          setName(e.target.value);
        } })
      ),
      h(
        Field,
        { key: "tags", label: "\u6807\u7B7E", hint: "\u7528\u9017\u53F7\u5206\u9694" },
        h("input", { type: "text", className: "iwb-input", value: tags, placeholder: "\u4F8B\u5982\uFF1A\u8FDE\u8863\u88D9, \u5B66\u9662\u98CE", onChange: function(e) {
          setTags(e.target.value);
        } })
      ),
      h(
        Field,
        { key: "desc", label: "\u7D20\u6750\u63CF\u8FF0" },
        h("textarea", { className: "iwb-textarea", rows: 4, value: description, onChange: function(e) {
          setDescription(e.target.value);
        } })
      )
    ]),
    h("div", { key: "foot", className: "iwb-modal-foot" }, [
      h("div", { key: "note", className: "iwb-foot-note" }, "\u56FE\u7247\u4F1A\u590D\u5236\u5230\u672C\u5730\u7D20\u6750\u5E93\uFF0C\u539F\u751F\u6210\u7ED3\u679C\u4FDD\u6301\u4E0D\u53D8"),
      h("div", { key: "actions", className: "iwb-row" }, [
        h("button", { key: "cancel", type: "button", className: "iwb-btn", onClick: onClose }, "\u53D6\u6D88"),
        h("button", { key: "save", type: "button", className: "iwb-btn primary", disabled: busy, onClick: submit }, busy ? "\u4FDD\u5B58\u4E2D\u2026" : "\u4FDD\u5B58\u7D20\u6750")
      ])
    ])
  ]));
}
function HistoryToRoleRefModal(props) {
  const record = props.record;
  const roles = Array.isArray(props.roles) ? props.roles : [];
  const onClose = props.onClose;
  const toast = props.toast;
  const onSaved = props.onSaved;
  const isBaseline = props.mode === "baseline";
  const defaults = isBaseline ? baselineDefaultsForRecord(record) : { label: "\u751F\u6210\u7ED3\u679C", refRole: "\u53C2\u8003\u56FE" };
  const initialRoleId = props.defaultRoleId && roles.some(function(r) {
    return r.id === props.defaultRoleId;
  }) ? props.defaultRoleId : roles[0] ? roles[0].id : "";
  const [roleId, setRoleId] = useState(initialRoleId);
  const [label, setLabel] = useState(props.defaultLabel || defaults.label);
  const [refRole, setRefRole] = useState(props.defaultRefRole || defaults.refRole);
  const [primary, setPrimary] = useState(isBaseline ? true : false);
  const [busy, setBusy] = useState(false);
  const dialogRef = useRef(null);
  useDialogA11y(true, onClose, dialogRef);
  async function submit() {
    if (busy || !record) return;
    if (!roleId) {
      if (toast) toast("\u89D2\u8272\u5E93\u8FD8\u6CA1\u6709\u89D2\u8272\uFF0C\u8BF7\u5148\u521B\u5EFA\u89D2\u8272", "error");
      return;
    }
    setBusy(true);
    try {
      const finalLabel = String(label || "").trim() || (isBaseline ? "\u57FA\u51C6\u53C2\u8003" : "\u751F\u6210\u7ED3\u679C");
      const res = await apiPost("/roles/" + encodeURIComponent(roleId) + "/refs/from-history", {
        historyId: record.id,
        index: 0,
        name: finalLabel,
        label: finalLabel,
        refRole,
        primary: isBaseline ? true : primary,
        source: isBaseline ? "history" : "history",
        note: isBaseline ? "\u4ECE\u751F\u6210\u7ED3\u679C\u91C7\u7EB3\u4E3A\u89D2\u8272\u57FA\u51C6" : "\u4ECE\u751F\u6210\u7ED3\u679C\u8BBE\u4E3A\u89D2\u8272\u53C2\u8003"
      });
      if (onSaved && res && res.role) onSaved(res.role);
      if (toast) toast(isBaseline ? "\u5DF2\u8BBE\u4E3A\u89D2\u8272\u57FA\u51C6" : "\u5DF2\u8BBE\u4E3A\u89D2\u8272\u53C2\u8003\u56FE", "success");
      onClose();
    } catch (e) {
      if (toast) toast((isBaseline ? "\u8BBE\u7F6E\u89D2\u8272\u57FA\u51C6\u5931\u8D25\uFF1A" : "\u8BBE\u7F6E\u89D2\u8272\u53C2\u8003\u5931\u8D25\uFF1A") + String(e && e.message || e), "error");
    } finally {
      setBusy(false);
    }
  }
  return h("div", {
    className: "iwb-modal-overlay",
    onMouseDown: function(e) {
      if (e.target === e.currentTarget) onClose();
    }
  }, h("div", { className: "iwb-modal", ref: dialogRef, tabIndex: -1, role: "dialog", "aria-modal": true, "aria-labelledby": "iwb-role-ref-title" }, [
    h("div", { key: "head", className: "iwb-modal-head" }, [
      h("div", { key: "t" }, [
        h("div", { key: "a", id: "iwb-role-ref-title", className: "iwb-modal-title" }, isBaseline ? "\u8BBE\u4E3A\u89D2\u8272\u57FA\u51C6" : "\u8BBE\u4E3A\u89D2\u8272\u53C2\u8003\u56FE"),
        h("div", { key: "b", className: "iwb-modal-sub" }, isBaseline ? "\u628A\u8FD9\u5F20\u7ED3\u679C\u590D\u5236\u8FDB\u89D2\u8272\u53C2\u8003\u56FE\u5E76\u8BBE\u4E3A\u4E3B\u53C2\u8003 / \u65B0\u57FA\u51C6\uFF0C\u540E\u7EED\u751F\u6210\u4F1A\u4F18\u5148\u53C2\u8003\u5B83" : "\u9009\u62E9\u89D2\u8272\u540E\u4F1A\u628A\u8FD9\u5F20\u7ED3\u679C\u590D\u5236\u8FDB\u89D2\u8272\u53C2\u8003\u56FE\u5E76\u751F\u6210\u65B0\u7248\u672C")
      ]),
      h("button", { key: "x", type: "button", className: "iwb-icon-btn", "aria-label": "\u5173\u95ED\u8BBE\u4E3A\u89D2\u8272\u53C2\u8003", onClick: onClose, title: "\u5173\u95ED" }, h(Icon, { name: "x", size: 18 }))
    ]),
    h("div", { key: "body", className: "iwb-modal-body" }, roles.length === 0 ? h("div", { key: "empty", className: "iwb-empty" }, ["\u89D2\u8272\u5E93\u8FD8\u6CA1\u6709\u89D2\u8272", h("div", { key: "s", className: "iwb-empty-sub" }, "\u8BF7\u5148\u5230\u300C\u89D2\u8272\u5E93\u300D\u521B\u5EFA\u89D2\u8272\uFF0C\u518D\u56DE\u6765\u8BBE\u4E3A\u53C2\u8003\u56FE")]) : [
      h(
        Field,
        { key: "role", label: "\u76EE\u6807\u89D2\u8272" },
        h(
          "select",
          { className: "iwb-input", value: roleId, onChange: function(e) {
            setRoleId(e.target.value);
          } },
          roles.map(function(r) {
            return h("option", { key: r.id, value: r.id }, r.name || r.id);
          })
        )
      ),
      h(
        Field,
        { key: "label", label: isBaseline ? "\u57FA\u51C6\u6807\u7B7E" : "\u53C2\u8003\u56FE\u6807\u7B7E" },
        h("input", { type: "text", className: "iwb-input", value: label, onChange: function(e) {
          setLabel(e.target.value);
        } })
      ),
      h(
        Field,
        { key: "rr", label: "\u53C2\u8003\u56FE\u7C7B\u578B" },
        h(
          "select",
          { className: "iwb-input", value: refRole, onChange: function(e) {
            setRefRole(e.target.value);
          } },
          ROLE_REF_ROLE_OPTIONS.map(function(x) {
            return h("option", { key: x, value: x }, x);
          })
        )
      ),
      h("label", { key: "primary", className: "iwb-check-row" }, [
        h("input", { key: "i", type: "checkbox", checked: isBaseline ? true : primary, disabled: isBaseline, onChange: function(e) {
          setPrimary(e.target.checked);
        } }),
        h("span", { key: "t" }, "\u8BBE\u4E3A\u4E3B\u53C2\u8003\u56FE / \u89D2\u8272\u57FA\u51C6")
      ])
    ]),
    h("div", { key: "foot", className: "iwb-modal-foot" }, [
      h("div", { key: "note", className: "iwb-foot-note" }, "\u89D2\u8272\u5904\u4E8E\u300C\u5DF2\u9501\u5B9A\u300D\u72B6\u6001\u65F6\u65E0\u6CD5\u6DFB\u52A0\u53C2\u8003\u56FE"),
      h("div", { key: "actions", className: "iwb-row" }, [
        h("button", { key: "cancel", type: "button", className: "iwb-btn", onClick: onClose }, "\u53D6\u6D88"),
        h("button", { key: "save", type: "button", className: "iwb-btn primary", disabled: busy || roles.length === 0, onClick: submit }, busy ? "\u4FDD\u5B58\u4E2D\u2026" : isBaseline ? "\u8BBE\u4E3A\u57FA\u51C6" : "\u8BBE\u4E3A\u53C2\u8003\u56FE")
      ])
    ])
  ]));
}
function CompareModal(props) {
  const a = props.a;
  const b = props.b;
  const onClose = props.onClose;
  const onAnalyzeReference = props.onAnalyzeReference;
  const onApplyPrompt = props.onApplyPrompt;
  const dialogRef = useRef(null);
  const [diff, setDiff] = useState({ busy: false, result: null, error: "" });
  const aId = a && a.id ? a.id : "";
  const bId = b && b.id ? b.id : "";
  useDialogA11y(!!(a && b), onClose, dialogRef);
  useEffect(function() {
    setDiff({ busy: false, result: null, error: "" });
  }, [aId, bId]);
  if (!a || !b) return null;
  async function runDiff() {
    if (diff.busy) return;
    setDiff({ busy: true, result: null, error: "" });
    try {
      const r = await apiPost("/history/compare", { aId: a.id, bId: b.id });
      setDiff({ busy: false, result: r && r.comparison ? r.comparison : null, error: "" });
    } catch (e) {
      setDiff({ busy: false, result: null, error: String(e && e.message || e) });
    }
  }
  const card = function(record, label) {
    const path = historyImagePath(record.id, 0);
    return h("div", { key: label, className: "iwb-compare-col" }, [
      h("div", { key: "h", className: "iwb-row" }, [
        h("span", { key: "l", className: "iwb-pill ok" }, label),
        h("span", { key: "t", className: "iwb-foot-hint" }, formatTime(record.updatedAt || record.createdAt))
      ]),
      h("div", { key: "im", className: "iwb-compare-img" }, h(Img, { path, alt: record.prompt || label })),
      h("div", { key: "p", className: "iwb-compare-prompt" }, record.prompt || "\uFF08\u65E0\u63D0\u793A\u8BCD\uFF09"),
      h("div", { key: "m", className: "iwb-foot-hint" }, [record.model, record.resolution, record.aspect, resultUsageText(record)].filter(Boolean).join(" \xB7 ")),
      onAnalyzeReference ? h("div", { key: "act", className: "iwb-row" }, [
        h("button", {
          key: "ai",
          type: "button",
          className: "iwb-btn tiny",
          title: "\u7528 DSH \u89C6\u89C9\u6A21\u578B\u7406\u89E3\u8FD9\u5F20\u7ED3\u679C\u56FE",
          onClick: function() {
            onAnalyzeReference({ type: "history", historyId: record.id, index: 0, name: record.prompt || record.id, path });
          }
        }, [h(Icon, { key: "i", name: "sparkles", size: 12 }), "AI \u7406\u89E3"])
      ]) : null
    ]);
  };
  const cmp = diff.result;
  const dims = cmp && cmp.dimensions ? [
    ["promptAdherence", "\u63D0\u793A\u8BCD\u7B26\u5408"],
    ["composition", "\u6784\u56FE"],
    ["lighting", "\u5149\u7EBF"],
    ["characterConsistency", "\u89D2\u8272\u4E00\u81F4"],
    ["artifacts", "\u753B\u9762\u7455\u75B5"],
    ["styleMatch", "\u98CE\u683C\u5339\u914D"]
  ].filter(function(x) {
    return cmp.dimensions[x[0]];
  }) : [];
  const diffNode = h("div", { key: "diff", className: "iwb-compare-diff" }, [
    h("div", { key: "bar", className: "iwb-row" }, [
      h("div", { key: "t", className: "iwb-section-title" }, "AI \u5DEE\u5F02\u5206\u6790"),
      h("button", {
        key: "run",
        type: "button",
        className: "iwb-btn tiny primary",
        disabled: diff.busy,
        onClick: runDiff
      }, diff.busy ? [h("span", { key: "s", className: "iwb-spinner" }), "\u5206\u6790\u4E2D\u2026"] : cmp ? "\u91CD\u65B0\u5206\u6790" : "\u5F00\u59CB AI \u5DEE\u5F02\u5206\u6790")
    ]),
    diff.error ? h("div", { key: "err", className: "iwb-validation" }, diff.error) : null,
    cmp ? h("div", { key: "res", className: "iwb-compare-diff-body" }, [
      cmp.summary ? h("div", { key: "sum", className: "iwb-compare-diff-summary" }, cmp.summary) : null,
      h("div", { key: "win", className: "iwb-row" }, [
        h("span", { key: "a", className: "iwb-pill" }, "A " + (cmp.scoreA ?? "-") + " \u5206"),
        h("span", { key: "b", className: "iwb-pill" }, "B " + (cmp.scoreB ?? "-") + " \u5206"),
        h("span", { key: "w", className: cx("iwb-pill", cmp.winner === "tie" ? "" : "ok") }, cmp.winner === "A" ? "\u63A8\u8350\u4FDD\u7559 A" : cmp.winner === "B" ? "\u63A8\u8350\u4FDD\u7559 B" : "\u4E24\u8005\u6301\u5E73")
      ]),
      dims.length ? h("div", { key: "dims", className: "iwb-compare-diff-dims" }, dims.map(function(x) {
        const d = cmp.dimensions[x[0]];
        return h("div", { key: x[0], className: "iwb-compare-diff-dim" }, [
          h("span", { key: "l", className: "iwb-review-score-label" }, x[1]),
          h("span", { key: "s", className: "iwb-foot-hint" }, "A " + d.a + " \xB7 B " + d.b + " \xB7 " + (d.winner === "tie" ? "\u6301\u5E73" : "\u80DC " + d.winner)),
          d.reason ? h("span", { key: "r" }, d.reason) : null
        ]);
      })) : null,
      cmp.differences && cmp.differences.length ? h("div", { key: "diff-list", className: "iwb-review-block" }, [
        h("div", { key: "t", className: "iwb-review-block-title" }, "\u5173\u952E\u5DEE\u5F02"),
        h("ul", { key: "list" }, cmp.differences.map(function(x, i) {
          return h("li", { key: i }, x);
        }))
      ]) : null,
      cmp.recommendations && cmp.recommendations.length ? h("div", { key: "rec", className: "iwb-review-block" }, [
        h("div", { key: "t", className: "iwb-review-block-title" }, "\u5EFA\u8BAE"),
        h("ul", { key: "list" }, cmp.recommendations.map(function(x, i) {
          return h("li", { key: i }, x);
        }))
      ]) : null,
      cmp.suggestedPrompt ? h("div", { key: "sp", className: "iwb-review-block" }, [
        h("div", { key: "t", className: "iwb-review-block-title" }, "\u5EFA\u8BAE\u63D0\u793A\u8BCD"),
        h("pre", { key: "p", className: "iwb-role-preview-text" }, cmp.suggestedPrompt)
      ]) : null,
      cmp.suggestedPrompt && onApplyPrompt ? h("div", { key: "acts", className: "iwb-row" }, [
        h("button", { key: "a", type: "button", className: "iwb-btn tiny primary", onClick: function() {
          onClose();
          onApplyPrompt(cmp.suggestedPrompt);
        } }, "\u91C7\u7528\u5EFA\u8BAE\u63D0\u793A\u8BCD")
      ]) : null
    ]) : null
  ]);
  return h("div", {
    className: "iwb-modal-overlay",
    onMouseDown: function(e) {
      if (e.target === e.currentTarget) onClose();
    }
  }, h("div", { className: "iwb-modal iwb-compare-modal", ref: dialogRef, tabIndex: -1, role: "dialog", "aria-modal": true, "aria-labelledby": "iwb-compare-title" }, [
    h("div", { key: "head", className: "iwb-modal-head" }, [
      h("div", { key: "t" }, [
        h("div", { key: "a", id: "iwb-compare-title", className: "iwb-modal-title" }, "A/B \u5BF9\u6BD4"),
        h("div", { key: "b", className: "iwb-modal-sub" }, "\u5E76\u6392\u67E5\u770B\u4E24\u6761\u751F\u6210\u7ED3\u679C\u7684\u6784\u56FE\u4E0E\u7EC6\u8282")
      ]),
      h("button", { key: "x", type: "button", className: "iwb-icon-btn", "aria-label": "\u5173\u95ED A/B \u5BF9\u6BD4", onClick: onClose, title: "\u5173\u95ED" }, h(Icon, { name: "x", size: 18 }))
    ]),
    h("div", { key: "body", className: "iwb-modal-body iwb-compare-body" }, [card(a, "A"), card(b, "B")]),
    diffNode
  ]));
}
function BatchReviewModal(props) {
  const state = props.state || null;
  const onClose = props.onClose;
  const dialogRef = useRef(null);
  useDialogA11y(!!state, onClose, dialogRef);
  if (!state) return null;
  const job = state.job || null;
  const result = state.result || null;
  const busy = !!state.busy;
  const total = Number(state.total || job && job.count || 0);
  const completed = Number(job && job.completed || 0);
  const rows = result && Array.isArray(result.items) ? result.items : job && Array.isArray(job.items) ? job.items.map(function(it) {
    const r = it && it.result && it.result.review ? it.result.review : null;
    return { historyId: it && it.historyId || "", status: it && it.status, skipped: !!(it && it.result && it.result.skipped), overall: r ? r.overall : null, error: it && it.error || "" };
  }) : [];
  return h("div", {
    className: "iwb-modal-overlay",
    onMouseDown: function(e) {
      if (e.target === e.currentTarget) onClose();
    }
  }, h("div", { className: "iwb-modal iwb-review-modal", ref: dialogRef, tabIndex: -1, role: "dialog", "aria-modal": true, "aria-labelledby": "iwb-batch-review-title" }, [
    h("div", { key: "head", className: "iwb-modal-head" }, [
      h("div", { key: "t" }, [
        h("div", { key: "a", id: "iwb-batch-review-title", className: "iwb-modal-title" }, "\u6279\u91CF AI \u8BC4\u56FE"),
        h("div", { key: "b", className: "iwb-modal-sub" }, busy ? "\u6B63\u5728\u6392\u961F\u8BC4\u5BA1\uFF0C\u7ED3\u679C\u4F1A\u81EA\u52A8\u5199\u56DE\u5386\u53F2\u8BB0\u5F55" : "\u6C47\u603B\u672C\u6B21\u6279\u91CF\u8BC4\u5BA1\u7ED3\u679C")
      ]),
      h("button", { key: "x", type: "button", className: "iwb-icon-btn", "aria-label": "\u5173\u95ED\u6279\u91CF\u8BC4\u56FE", onClick: onClose, title: "\u5173\u95ED" }, h(Icon, { name: "x", size: 18 }))
    ]),
    h("div", { key: "body", className: "iwb-modal-body iwb-review-body" }, [
      busy && !result ? h("div", { key: "busy", className: "iwb-review-state" }, [
        h("span", { key: "s", className: "iwb-spinner" }),
        h("span", { key: "t" }, job && job.stage || "\u6279\u91CF\u8BC4\u56FE\u4E2D\u2026")
      ]) : state.error ? h("div", { key: "err", className: "iwb-review-state bad" }, [
        h("div", { key: "m", className: "iwb-validation" }, state.error),
        h("div", { key: "acts", className: "iwb-row" }, [h("button", { key: "x", type: "button", className: "iwb-btn tiny", onClick: onClose }, "\u5173\u95ED")])
      ]) : result ? h(React.Fragment, { key: "res" }, [
        h("div", { key: "summary", className: "iwb-review-summary" }, [
          h("span", { key: "n", className: "iwb-pill ok" }, "\u5171 " + (result.total || total) + " \u5F20"),
          h("span", { key: "new", className: "iwb-pill" }, "\u65B0\u8BC4 " + (result.reviewed || 0)),
          result.alreadyReviewed ? h("span", { key: "skip", className: "iwb-pill" }, "\u8DF3\u8FC7\u5DF2\u6709 " + result.alreadyReviewed) : null,
          result.failed ? h("span", { key: "fail", className: "iwb-pill lock" }, "\u5931\u8D25 " + result.failed) : null,
          result.averageOverall != null ? h("span", { key: "avg", className: "iwb-pill ok" }, "\u5E73\u5747 " + result.averageOverall + " \u5206") : null,
          result.bestId ? h("span", { key: "best", className: "iwb-pill ok" }, "\u6700\u4F73 " + result.bestId + " \xB7 " + (result.bestOverall ?? "-") + " \u5206") : null,
          result.lowCount ? h("span", { key: "low", className: "iwb-pill lock" }, "\u4F4E\u5206 " + result.lowCount) : null
        ]),
        h("div", { key: "rows", className: "iwb-task-list" }, rows.map(function(row, i) {
          const status = row.status === "failed" ? "\u5931\u8D25" : row.status === "cancelled" ? "\u5DF2\u53D6\u6D88" : row.skipped ? "\u5DF2\u6709\u8BC4\u56FE" : "\u5DF2\u8BC4\u56FE";
          const score = row.overall == null ? "" : row.overall + " \u5206";
          const isBestRow = !!(result.bestId && row.historyId === result.bestId);
          const isProblemRow = !!(Array.isArray(result.problemIds) && result.problemIds.indexOf(row.historyId) >= 0);
          return h("div", { key: (row.historyId || "row") + ":" + i, className: "iwb-task-row" }, [
            h("div", { key: "main", className: "iwb-task-main" }, [
              h("div", { key: "top", className: "iwb-row" }, [
                h("span", { key: "id", className: "iwb-task-stage" }, row.historyId || "\u672A\u547D\u540D\u7ED3\u679C"),
                h("span", { key: "st", className: cx("iwb-pill", row.status === "done" && "ok", row.status === "failed" && "lock") }, status),
                score ? h("span", { key: "sc", className: "iwb-foot-hint" }, score) : null,
                isBestRow ? h("span", { key: "best", className: "iwb-pill ok" }, "\u6700\u4F73") : null,
                isProblemRow ? h("span", { key: "prob", className: "iwb-pill lock" }, "\u95EE\u9898\u56FE \xB7 \u5EFA\u8BAE\u91CD\u8DD1") : null
              ]),
              row.error ? h("div", { key: "e", className: "iwb-live-err" }, row.error) : null
            ])
          ]);
        }))
      ]) : h("div", { key: "idle", className: "iwb-review-state" }, "\u6682\u65E0\u6279\u91CF\u8BC4\u56FE\u7ED3\u679C")
    ]),
    h("div", { key: "foot", className: "iwb-modal-foot" }, [
      h("div", { key: "note", className: "iwb-foot-note" }, "\u8BC4\u56FE\u4F7F\u7528 DSH \u5F53\u524D\u89C6\u89C9\u6A21\u578B\uFF1B\u53EF\u5173\u95ED\u5F39\u7A97\uFF0C\u4EFB\u52A1\u4F1A\u5728\u540E\u53F0\u7EE7\u7EED\uFF0C\u53EF\u5728\u4EFB\u52A1\u4E2D\u5FC3\u67E5\u770B\u3002"),
      h("div", { key: "acts", className: "iwb-row" }, [
        h("button", { key: "close", type: "button", className: "iwb-btn primary", onClick: onClose }, "\u5173\u95ED")
      ])
    ])
  ]));
}
function TaskCenterModal(props) {
  const open = props.open;
  const jobs = Array.isArray(props.jobs) ? props.jobs : [];
  const onClose = props.onClose;
  const dialogRef = useRef(null);
  useDialogA11y(open, onClose, dialogRef);
  if (!open) return null;
  function statusLabel(status) {
    return status === "running" ? "\u8FDB\u884C\u4E2D" : status === "done" ? "\u5DF2\u5B8C\u6210" : status === "cancelled" ? "\u5DF2\u53D6\u6D88" : "\u5931\u8D25";
  }
  const body = props.loading && jobs.length === 0 ? h("div", { key: "loading", className: "iwb-modal-loading" }, "\u8BFB\u53D6\u4EFB\u52A1\u4E2D\u2026") : jobs.length === 0 ? h("div", { key: "empty", className: "iwb-empty" }, ["\u8FD8\u6CA1\u6709\u540E\u53F0\u4EFB\u52A1", h("div", { key: "s", className: "iwb-empty-sub" }, "\u751F\u6210\u56FE\u7247\u3001\u89D2\u8272\u53C2\u8003\u56FE\u6216\u4E00\u81F4\u6027\u6D4B\u8BD5\u65F6\u4F1A\u51FA\u73B0\u5728\u8FD9\u91CC")]) : h("div", { key: "list", className: "iwb-task-list" }, jobs.map(function(job) {
    const kindLabel = JOB_KIND_LABELS[job.kind] || job.kind || "\u540E\u53F0\u4EFB\u52A1";
    const isRole = job.kind === "role-generate" || job.kind === "role-consistency" || job.kind === "role";
    const isAsset = job.kind === "asset-extract";
    const running = job.status === "running";
    return h("div", { key: job.id, className: "iwb-task-row" }, [
      h("div", { key: "main", className: "iwb-task-main" }, [
        h("div", { key: "top", className: "iwb-row" }, [
          h("span", { key: "k", className: "iwb-pill" }, kindLabel),
          h("span", { key: "st", className: cx("iwb-pill", job.status === "done" && "ok", job.status === "failed" && "lock") }, statusLabel(job.status)),
          h("span", { key: "t", className: "iwb-foot-hint" }, formatTime(new Date(job.createdAt || Date.now()).toISOString()))
        ]),
        h("div", { key: "stage", className: "iwb-task-stage" }, job.stage || (running ? "\u8FDB\u884C\u4E2D\u2026" : statusLabel(job.status))),
        h("div", { key: "meta", className: "iwb-foot-hint" }, [
          job.count > 1 ? "\u5B8C\u6210 " + job.completed + " / " + job.count : "",
          Number(job.cancelled) > 0 ? "\u5DF2\u53D6\u6D88 " + Number(job.cancelled) : "",
          job.elapsedMs ? "\u8017\u65F6 " + formatDurationMs(job.elapsedMs) : "",
          job.roleId ? "\u89D2\u8272 " + job.roleId : "",
          job.sessionId ? "\u4F1A\u8BDD " + String(job.sessionId).slice(-8) : ""
        ].filter(Boolean).join(" \xB7 ")),
        job.error ? h("div", { key: "err", className: "iwb-live-err" }, job.error) : null,
        Array.isArray(job.prompts) && job.prompts.length || job.apiPrompt || job.fullPrompt || job.prompt ? h("details", { key: "prompt", className: "iwb-task-prompt" }, [
          h("summary", { key: "s", className: "iwb-task-prompt-summary" }, [
            "\u672C\u6B21\u6267\u884C\u63D0\u793A\u8BCD",
            Array.isArray(job.prompts) && job.prompts.length > 1 ? "\uFF08" + job.prompts.length + " \u4E2A\uFF09" : "",
            job.model ? " \xB7 " + job.model : ""
          ].join("")),
          h("div", { key: "b", className: "iwb-task-prompt-body" }, h(PromptExecutionList, {
            prompts: job.prompts,
            prompt: job.prompt,
            fullPrompt: job.fullPrompt,
            apiPrompt: job.apiPrompt,
            compacted: job.fullPrompt && job.apiPrompt && job.fullPrompt !== job.apiPrompt
          }))
        ]) : null
      ]),
      h("div", { key: "actions", className: "iwb-task-actions" }, [
        running ? h("button", {
          key: "cancel",
          type: "button",
          className: "iwb-btn tiny",
          disabled: props.cancelBusy === job.id,
          onClick: function() {
            if (props.onCancel) props.onCancel(job);
          }
        }, props.cancelBusy === job.id ? "\u53D6\u6D88\u4E2D\u2026" : "\u53D6\u6D88") : null,
        h("button", {
          key: "view",
          type: "button",
          className: "iwb-btn tiny",
          onClick: function() {
            if (props.onOpenWorkspace) props.onOpenWorkspace(job);
            onClose();
          }
        }, isRole ? "\u67E5\u770B\u89D2\u8272" : isAsset ? "\u67E5\u770B\u7D20\u6750" : "\u67E5\u770B\u4F5C\u54C1")
      ])
    ]);
  }));
  return h("div", {
    className: "iwb-modal-overlay",
    onMouseDown: function(e) {
      if (e.target === e.currentTarget) onClose();
    }
  }, h("div", { className: "iwb-modal iwb-task-modal", ref: dialogRef, tabIndex: -1, role: "dialog", "aria-modal": true, "aria-labelledby": "iwb-task-title" }, [
    h("div", { key: "head", className: "iwb-modal-head" }, [
      h("div", { key: "t" }, [
        h("div", { key: "a", id: "iwb-task-title", className: "iwb-modal-title" }, "\u5168\u5C40\u4EFB\u52A1\u4E2D\u5FC3"),
        h("div", { key: "b", className: "iwb-modal-sub" }, "\u67E5\u770B\u5F53\u524D\u4E0E\u5386\u53F2\u4EFB\u52A1\uFF1B\u4EFB\u52A1\u63D0\u793A\u8BCD\u548C\u7ED3\u679C\u5173\u8054\u4F1A\u6301\u4E45\u4FDD\u7559")
      ]),
      h("div", { key: "acts", className: "iwb-row" }, [
        h("button", { key: "r", type: "button", className: "iwb-btn small", disabled: !!props.loading, onClick: function() {
          if (props.onRefresh) props.onRefresh();
        } }, props.loading ? "\u5237\u65B0\u4E2D\u2026" : "\u5237\u65B0"),
        h("button", { key: "x", type: "button", className: "iwb-icon-btn", "aria-label": "\u5173\u95ED\u4EFB\u52A1\u4E2D\u5FC3", onClick: onClose, title: "\u5173\u95ED" }, h(Icon, { name: "x", size: 18 }))
      ])
    ]),
    h("div", { key: "body", className: "iwb-modal-body" }, [body])
  ]));
}
function TemplateSaveModal(props) {
  const draft = props.draft;
  const onClose = props.onClose;
  const [name2, setName] = useState(draft && draft.name || "");
  const [busy, setBusy] = useState(false);
  const dialogRef = useRef(null);
  useDialogA11y(!!draft, onClose, dialogRef);
  if (!draft) return null;
  async function submit() {
    if (busy) return;
    setBusy(true);
    try {
      await props.onSave(Object.assign({}, draft, { name: String(name2 || "").trim() || draft.name }));
      onClose();
    } catch (e) {
    } finally {
      setBusy(false);
    }
  }
  return h("div", {
    className: "iwb-modal-overlay",
    onMouseDown: function(e) {
      if (e.target === e.currentTarget) onClose();
    }
  }, h("div", { className: "iwb-modal", ref: dialogRef, tabIndex: -1, role: "dialog", "aria-modal": true, "aria-labelledby": "iwb-template-save-title" }, [
    h("div", { key: "head", className: "iwb-modal-head" }, [
      h("div", { key: "t" }, [
        h("div", { key: "a", id: "iwb-template-save-title", className: "iwb-modal-title" }, "\u4FDD\u5B58\u63D0\u793A\u8BCD\u6A21\u677F"),
        h("div", { key: "b", className: "iwb-modal-sub" }, "\u4FDD\u5B58\u5F53\u524D\u63D0\u793A\u8BCD\u3001\u6A21\u5F0F\u3001\u753B\u98CE\u4E0E\u753B\u5E45\u53C2\u6570\uFF0C\u65B9\u4FBF\u4E0B\u6B21\u4E00\u952E\u5957\u7528")
      ]),
      h("button", { key: "x", type: "button", className: "iwb-icon-btn", "aria-label": "\u5173\u95ED\u4FDD\u5B58\u6A21\u677F", onClick: onClose, title: "\u5173\u95ED" }, h(Icon, { name: "x", size: 18 }))
    ]),
    h("div", { key: "body", className: "iwb-modal-body" }, [
      h(
        Field,
        { key: "name", label: "\u6A21\u677F\u540D\u79F0" },
        h("input", { type: "text", className: "iwb-input", value: name2, placeholder: "\u4F8B\u5982\uFF1A\u6D77\u8FB9\u4EBA\u50CF / \u670D\u88C5\u4E09\u89C6\u56FE", onChange: function(e) {
          setName(e.target.value);
        } })
      ),
      h("div", { key: "preview", className: "iwb-prompt-pre", style: { maxHeight: "180px", overflow: "auto" } }, draft.prompt || "")
    ]),
    h("div", { key: "foot", className: "iwb-modal-foot" }, [
      h("div", { key: "note", className: "iwb-foot-note" }, "\u6A21\u677F\u53EA\u4FDD\u5B58\u5728\u672C\u673A\uFF0C\u4E0D\u5305\u542B\u53C2\u8003\u56FE\u548C API Key"),
      h("div", { key: "actions", className: "iwb-row" }, [
        h("button", { key: "cancel", type: "button", className: "iwb-btn", onClick: onClose }, "\u53D6\u6D88"),
        h("button", { key: "save", type: "button", className: "iwb-btn primary", disabled: busy, onClick: submit }, busy ? "\u4FDD\u5B58\u4E2D\u2026" : "\u4FDD\u5B58\u6A21\u677F")
      ])
    ])
  ]));
}
function AssetEditModal(props) {
  const entry = props.entry;
  const toast = props.toast;
  const [name2, setName] = useState(entry.name || "");
  const [tags, setTags] = useState((entry.tags || []).join(", "));
  const [description, setDescription] = useState(entry.description || "");
  const [cover, setCover] = useState(entry.cover || "");
  const [pieces, setPieces] = useState(function() {
    return (entry.pieces || []).map(function(p) {
      return { name: p.name || "", label: p.label || "", cutout: !!p.cutout, box: p.box };
    });
  });
  const [busy, setBusy] = useState(false);
  const dialogRef = useRef(null);
  useDialogA11y(true, function() {
    if (!busy) props.onClose();
  }, dialogRef);
  const images = entry.images || [];
  async function save() {
    if (busy) return;
    setBusy(true);
    try {
      const patch = { name: name2, tags, description };
      if (images.length > 1) patch.cover = cover;
      if (pieces.length) patch.pieces = pieces.map(function(p) {
        return { name: p.name, label: p.label, cutout: p.cutout, box: p.box };
      });
      await props.onSave(patch);
      props.onClose();
    } catch (e) {
      if (toast) toast("\u4FDD\u5B58\u5931\u8D25\uFF1A" + String(e && e.message || e), "error");
    } finally {
      setBusy(false);
    }
  }
  return h("div", {
    className: "iwb-modal-overlay",
    onMouseDown: function(e) {
      if (e.target === e.currentTarget && !busy) props.onClose();
    }
  }, h("div", {
    className: "iwb-modal",
    ref: dialogRef,
    tabIndex: -1,
    role: "dialog",
    "aria-modal": true,
    "aria-labelledby": "iwb-edit-asset-title"
  }, [
    h("div", { key: "head", className: "iwb-modal-head" }, [
      h("div", { key: "t" }, [
        h("div", { key: "a", id: "iwb-edit-asset-title", className: "iwb-modal-title" }, "\u7F16\u8F91\u7D20\u6750"),
        h("div", { key: "b", className: "iwb-modal-sub" }, (CAT_LABELS[entry.category] || entry.category) + " \xB7 " + entry.id)
      ]),
      h("button", { key: "x", type: "button", className: "iwb-icon-btn", "aria-label": "\u5173\u95ED\u7F16\u8F91\u7D20\u6750", title: "\u5173\u95ED", onClick: function() {
        if (!busy) props.onClose();
      } }, h(Icon, { name: "x", size: 18 }))
    ]),
    h("div", { key: "body", className: "iwb-modal-body" }, [
      h(
        Field,
        { key: "name", label: "\u7D20\u6750\u540D\u79F0" },
        h("input", { type: "text", className: "iwb-input", value: name2, onChange: function(e) {
          setName(e.target.value);
        } })
      ),
      h(
        Field,
        { key: "tags", label: "\u6807\u7B7E", hint: "\u7528\u9017\u53F7\u5206\u9694\uFF0C\u4F8B\u5982\uFF1A\u5B66\u9662, \u6C34\u624B\u670D, \u767E\u8936\u88D9" },
        h("input", { type: "text", className: "iwb-input", value: tags, onChange: function(e) {
          setTags(e.target.value);
        } })
      ),
      h(
        Field,
        { key: "desc", label: "\u5916\u89C2\u63CF\u8FF0", hint: "\u4F1A\u5199\u5165\u540E\u7EED\u751F\u6210\u7684\u53C2\u8003\u56FE\u8BF4\u660E" },
        h("textarea", { className: "iwb-textarea", rows: 4, value: description, onChange: function(e) {
          setDescription(e.target.value);
        } })
      ),
      images.length > 1 ? h(
        Field,
        { key: "cover", label: "\u5C01\u9762\u56FE\u7247", hint: "\u9009\u62E9\u4E00\u5F20\u56FE\u7247\u4F5C\u4E3A\u5217\u8868\u4E0E\u5361\u7247\u5C01\u9762" },
        h(
          "select",
          { className: "iwb-input", value: cover, onChange: function(e) {
            setCover(e.target.value);
          } },
          images.map(function(img) {
            return h("option", { key: img.file, value: img.file }, img.file);
          })
        )
      ) : null,
      pieces.length ? h("div", { key: "pieces", className: "iwb-field" }, [
        h("span", { key: "l", className: "iwb-field-label" }, "\u90E8\u4EF6\u4FE1\u606F"),
        h("div", { key: "list", className: "iwb-lib-piece-edit" }, pieces.map(function(p, index) {
          return h("div", { key: index, className: "iwb-lib-piece-edit-row" }, [
            h("input", {
              key: "n",
              type: "text",
              className: "iwb-input small",
              value: p.name,
              placeholder: "\u90E8\u4EF6 " + (index + 1),
              onChange: function(e) {
                setPieces(function(prev) {
                  return prev.map(function(x, i) {
                    return i === index ? Object.assign({}, x, { name: e.target.value }) : x;
                  });
                });
              }
            }),
            h("input", {
              key: "lb",
              type: "text",
              className: "iwb-input small",
              value: p.label,
              placeholder: "\u6807\u7B7E / \u7C7B\u578B",
              onChange: function(e) {
                setPieces(function(prev) {
                  return prev.map(function(x, i) {
                    return i === index ? Object.assign({}, x, { label: e.target.value }) : x;
                  });
                });
              }
            }),
            p.cutout ? h("span", { key: "c", className: "iwb-pill ok" }, "\u900F\u660E") : null
          ]);
        }))
      ]) : null
    ]),
    h("div", { key: "foot", className: "iwb-modal-foot" }, [
      h("div", { key: "note", className: "iwb-foot-note" }, entry.kind === "file" ? "\u4FDD\u5B58\u540E\u4F1A\u8F6C\u4E3A\u6807\u51C6\u6587\u4EF6\u5939\u7D20\u6750\uFF0C\u539F\u56FE\u4FDD\u6301\u4E0D\u53D8" : "\u56FE\u7247\u6587\u4EF6\u4E0E\u90E8\u4EF6\u5750\u6807\u4FDD\u6301\u4E0D\u53D8"),
      h("div", { key: "actions", className: "iwb-row" }, [
        h("button", { key: "cancel", type: "button", className: "iwb-btn", disabled: busy, onClick: props.onClose }, "\u53D6\u6D88"),
        h("button", { key: "save", type: "button", className: "iwb-btn primary", disabled: busy, onClick: save }, busy ? "\u4FDD\u5B58\u4E2D\u2026" : "\u4FDD\u5B58\u4FEE\u6539")
      ])
    ])
  ]));
}
function AddMaterialModal(props) {
  const toast = props.toast;
  const initialCategory = props.category && CATS.indexOf(props.category) >= 0 ? props.category : "outfits";
  const [category, setCategory] = useState(initialCategory);
  const [files, setFiles] = useState(function() {
    return Array.from(props.files || []).filter(isImageFile);
  });
  const [tags, setTags] = useState("");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [dragOver, setDragOver] = useState(false);
  const inputRef = useRef(null);
  const dialogRef = useRef(null);
  useDialogA11y(true, function() {
    if (!busy) props.onClose();
  }, dialogRef);
  function addFiles(list) {
    const picked = Array.from(list || []).filter(isImageFile);
    if (!picked.length) {
      if (toast) toast("\u53EA\u652F\u6301 PNG / JPEG / WebP / GIF \u56FE\u7247", "error");
      return;
    }
    setFiles(function(prev) {
      const seen = new Set(prev.map(fileKeyOf));
      return prev.concat(picked.filter(function(f) {
        const key = fileKeyOf(f);
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      }));
    });
  }
  function onPick(ev) {
    const list = ev.target.files ? Array.from(ev.target.files) : [];
    ev.target.value = "";
    addFiles(list);
  }
  function onDrop(ev) {
    ev.preventDefault();
    ev.stopPropagation();
    setDragOver(false);
    readDroppedFiles(ev.dataTransfer).then(addFiles).catch(function(e) {
      if (toast) toast("\u8BFB\u53D6\u62D6\u5165\u6587\u4EF6\u5931\u8D25\uFF1A" + String(e && e.message || e), "error");
    });
  }
  async function importAll() {
    if (!files.length || busy) return;
    setBusy(true);
    const imported = [];
    let skipped = 0;
    try {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        if (file.size > 30 * 1024 * 1024) {
          skipped++;
          continue;
        }
        setProgress("\u5BFC\u5165\u4E2D " + (i + 1) + " / " + files.length + "\u2026");
        const dataUrl = await fileToDataUrl(file);
        const base = String(file.name || "").replace(/\.[^.]+$/, "") || "\u672A\u547D\u540D\u7D20\u6750";
        const r = await apiPost("/library/save", {
          category,
          name: base,
          tags,
          description: "",
          images: [{ name: file.name, dataUrl }]
        });
        if (r && r.entry) imported.push(r.entry);
      }
      if (imported.length) {
        if (toast) toast("\u5DF2\u5BFC\u5165 " + imported.length + " \u4E2A\u7D20\u6750\u5230\u300C" + (CAT_LABELS[category] || category) + "\u300D" + (skipped ? "\uFF0C\u8DF3\u8FC7 " + skipped + " \u4E2A\u5927\u6587\u4EF6" : ""), "success");
        if (props.onImported) props.onImported(imported);
        props.onClose();
      } else if (skipped) {
        if (toast) toast("\u6CA1\u6709\u5BFC\u5165\uFF1A\u56FE\u7247\u8D85\u8FC7 30MB \u4E0A\u9650", "error");
      }
    } catch (e) {
      if (toast) toast("\u5BFC\u5165\u5931\u8D25\uFF1A" + String(e && e.message || e), "error");
    } finally {
      setBusy(false);
      setProgress("");
    }
  }
  return h("div", {
    className: "iwb-modal-overlay",
    onMouseDown: function(e) {
      if (e.target === e.currentTarget && !busy) props.onClose();
    }
  }, h("div", {
    className: "iwb-modal",
    ref: dialogRef,
    tabIndex: -1,
    role: "dialog",
    "aria-modal": true,
    "aria-labelledby": "iwb-add-material-title"
  }, [
    h("div", { key: "head", className: "iwb-modal-head" }, [
      h("div", { key: "t" }, [
        h("div", { key: "a", id: "iwb-add-material-title", className: "iwb-modal-title" }, "\u5BFC\u5165\u7D20\u6750\u5230\u7D20\u6750\u5E93"),
        h("div", { key: "b", className: "iwb-modal-sub" }, "\u652F\u6301\u591A\u9009\u56FE\u7247\u6216\u62D6\u5165\u6587\u4EF6\u5939\uFF0C\u5355\u5F20\u4E0D\u8D85\u8FC7 30MB")
      ]),
      h("button", { key: "x", type: "button", className: "iwb-icon-btn", "aria-label": "\u5173\u95ED\u5BFC\u5165\u7D20\u6750", title: "\u5173\u95ED", onClick: function() {
        if (!busy) props.onClose();
      } }, h(Icon, { name: "x", size: 18 }))
    ]),
    h("div", { key: "body", className: "iwb-modal-body" }, [
      h(
        Field,
        { key: "cat", label: "\u4FDD\u5B58\u5230\u5206\u7C7B" },
        h(
          "select",
          { className: "iwb-input", value: category, disabled: busy, onChange: function(e) {
            setCategory(e.target.value);
          } },
          CATS.map(function(c) {
            return h("option", { key: c, value: c }, CAT_LABELS[c] || c);
          })
        )
      ),
      h("div", {
        key: "drop",
        className: cx("iwb-lib-dropzone", dragOver && "over"),
        onDragEnter: function(ev) {
          if (hasFileDrop(ev.dataTransfer)) {
            ev.preventDefault();
            setDragOver(true);
          }
        },
        onDragOver: function(ev) {
          if (hasFileDrop(ev.dataTransfer)) {
            ev.preventDefault();
            ev.dataTransfer.dropEffect = "copy";
            setDragOver(true);
          }
        },
        onDragLeave: function() {
          setDragOver(false);
        },
        onDrop,
        onClick: function() {
          if (!busy && inputRef.current) inputRef.current.click();
        },
        role: "button",
        tabIndex: 0,
        onKeyDown: function(ev) {
          if ((ev.key === "Enter" || ev.key === " ") && !busy) {
            ev.preventDefault();
            if (inputRef.current) inputRef.current.click();
          }
        }
      }, [
        h(Icon, { key: "i", name: "upload", size: 22 }),
        h("div", { key: "a" }, "\u70B9\u51FB\u9009\u62E9\u56FE\u7247\uFF0C\u6216\u628A\u56FE\u7247 / \u6587\u4EF6\u5939\u62D6\u5230\u8FD9\u91CC"),
        h("div", { key: "b", className: "iwb-empty-sub" }, files.length ? "\u5DF2\u9009\u62E9 " + files.length + " \u5F20\u56FE\u7247" : "\u652F\u6301 PNG / JPEG / WebP / GIF")
      ]),
      h("input", { key: "f", ref: inputRef, type: "file", accept: "image/*", multiple: true, style: { display: "none" }, onChange: onPick }),
      files.length ? h("div", { key: "files", className: "iwb-lib-add-files" }, files.map(function(file, index) {
        return h("div", { key: fileKeyOf(file) + ":" + index, className: "iwb-lib-add-file" }, [
          h("span", { key: "n", className: "iwb-asset-name", title: file.name }, file.name),
          h("span", { key: "s", className: "iwb-asset-tag" }, formatBytes(file.size)),
          h("button", { key: "x", type: "button", className: "iwb-icon-btn tiny", disabled: busy, title: "\u79FB\u9664\u6587\u4EF6", onClick: function() {
            setFiles(function(prev) {
              return prev.filter(function(_, i) {
                return i !== index;
              });
            });
          } }, h(Icon, { name: "x", size: 12 }))
        ]);
      })) : null,
      h(
        Field,
        { key: "tags", label: "\u7EDF\u4E00\u6807\u7B7E\uFF08\u53EF\u9009\uFF09", hint: "\u7528\u9017\u53F7\u5206\u9694\uFF0C\u4F1A\u5E94\u7528\u5230\u672C\u6B21\u5BFC\u5165\u7684\u6240\u6709\u7D20\u6750" },
        h("input", { type: "text", className: "iwb-input", value: tags, disabled: busy, placeholder: "\u4F8B\u5982\uFF1A\u5B66\u9662, \u6C34\u624B\u670D", onChange: function(e) {
          setTags(e.target.value);
        } })
      )
    ]),
    h("div", { key: "foot", className: "iwb-modal-foot" }, [
      h("div", { key: "note", className: "iwb-foot-note" }, "\u56FE\u7247\u4F1A\u6309\u5F53\u524D\u5206\u7C7B\u4FDD\u5B58\u5230\u672C\u5730\u7D20\u6750\u5E93"),
      h("div", { key: "actions", className: "iwb-row" }, [
        h("button", { key: "cancel", type: "button", className: "iwb-btn", disabled: busy, onClick: props.onClose }, "\u53D6\u6D88"),
        h("button", { key: "ok", type: "button", className: "iwb-btn primary", disabled: busy || !files.length, onClick: importAll }, busy ? progress || "\u5BFC\u5165\u4E2D\u2026" : "\u5BFC\u5165 " + files.length + " \u5F20\u5230\u7D20\u6750\u5E93")
      ])
    ])
  ]));
}

// src/client/workbench/RightbarWorkbench.js
function ResourceImageInner(props) {
  const snap = props.useResource(props.address);
  const value = snap && snap.value;
  if (snap && (snap.status === "failed" || snap.status === "none")) {
    return h(Img, { path: props.fallbackPath, alt: props.alt || "\u751F\u6210\u7ED3\u679C", className: props.className, onClick: props.onClick });
  }
  if (value && value.url) {
    return h("img", {
      src: value.url,
      alt: props.alt || "\u751F\u6210\u7ED3\u679C",
      className: props.className,
      onClick: props.onClick,
      draggable: false
    });
  }
  return h("div", { className: "iwb-rb-img-ph" }, h("span", { className: "iwb-spinner" }));
}
function ResourceImage(props) {
  if (typeof props.useResource === "function") return h(ResourceImageInner, props);
  return h(Img, { path: props.fallbackPath, alt: props.alt || "\u751F\u6210\u7ED3\u679C", className: props.className, onClick: props.onClick });
}
function RightbarWorkbench(props) {
  const sessionId = props && props.sessionId ? String(props.sessionId) : "";
  const useResourceHook = props && typeof props.useResource === "function" ? props.useResource : null;
  const [state, setState] = useState(null);
  const [dataWarnings, setDataWarnings] = useState([]);
  const [history, setHistory] = useState([]);
  const [templates, setTemplates] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [hydrated, setHydrated] = useState(false);
  const [prompt, setPrompt] = useState("");
  const [style, setStyle] = useState("");
  const [aspect, setAspect] = useState("3:4");
  const [resolution, setResolution] = useState("1K");
  const [count, setCount] = useState(1);
  const [transparent, setTransparent] = useState(false);
  const [templateId, setTemplateId] = useState("");
  const [job, setJob] = useState(null);
  const [toast, setToast] = useState(null);
  const [detail, setDetail] = useState(null);
  const [assist, setAssist] = useState(null);
  const [assetTarget, setAssetTarget] = useState(null);
  const [roleRefTarget, setRoleRefTarget] = useState(null);
  const [roleOptions, setRoleOptions] = useState([]);
  const [reviewBusy, setReviewBusy] = useState("");
  const genConfirm = useGenerateConfirm();
  const loadedSessionRef = useRef("");
  const hydratedRef = useRef(false);
  const toastTimer = useRef(null);
  const detailRef = useRef(null);
  useDialogA11y(!!detail, function() {
    setDetail(null);
  }, detailRef);
  const showToast = useCallback(function(message, kind) {
    setToast({ message: String(message || ""), kind: kind || "info" });
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(function() {
      setToast(null);
    }, 3e3);
  }, []);
  useEffect(function() {
    return function() {
      clearTimeout(toastTimer.current);
    };
  }, []);
  const loadData = useCallback(function() {
    const sid = sessionId || resolveActiveSessionId();
    setLoading(true);
    setError("");
    return Promise.all([
      apiGet("/state"),
      apiGet("/history?limit=16&offset=0"),
      apiGet("/templates"),
      sid ? apiGet("/context?session=" + encodeURIComponent(sid)) : Promise.resolve(null)
    ]).then(function(arr) {
      const st = arr[0] || null;
      const items = arr[1] && arr[1].items || [];
      const tpl = arr[2] && Array.isArray(arr[2].items) ? arr[2].items : [];
      setState(st);
      setDataWarnings(dataWarningsOf(st));
      setHistory(items);
      setTemplates(tpl);
      if (loadedSessionRef.current !== sid) {
        loadedSessionRef.current = sid;
        const hostCtx = arr[3] && arr[3].context && arr[3].context.updatedAt ? arr[3].context : null;
        if (hostCtx && sid) sessionContextStore.set(sid, hostCtx);
        const stored = hostCtx || (sid ? sessionContextStore.get(sid) : null);
        const d = st && st.config && st.config.defaults || {};
        const prefStyle = st && st.preferences && st.preferences.defaultStyle || "";
        setPrompt(stored && typeof stored.prompt === "string" ? stored.prompt : "");
        setStyle(stored && typeof stored.style === "string" ? stored.style : prefStyle);
        setAspect(stored && stored.aspect || d.aspect || "3:4");
        setResolution(stored && stored.resolution || d.resolution || "1K");
        setCount(stored && Number(stored.count) > 0 ? Math.max(1, Math.min(4, Number(stored.count))) : 1);
        setTransparent(false);
        setJob(null);
        setAssist(null);
        setDetail(null);
      }
      hydratedRef.current = true;
      setHydrated(true);
    }).catch(function(e) {
      hydratedRef.current = false;
      setHydrated(false);
      setError(String(e && e.message || e));
    }).finally(function() {
      setLoading(false);
    });
  }, [sessionId]);
  useEffect(function() {
    loadData();
  }, [loadData]);
  useEffect(function() {
    if (!sessionId) {
      setJob(null);
      return;
    }
    const saved = readStoredJob(sessionJobKey(ACTIVE_CREATE_JOB_KEY, sessionId));
    if (saved && saved.jobId) {
      setJob({ id: saved.jobId, status: "running", stage: "\u6062\u590D\u8FDB\u5EA6\u2026", items: [], count: saved.count || 1 });
    } else {
      setJob(null);
    }
  }, [sessionId]);
  useEffect(function() {
    if (!job || !job.id || job.status !== "running") return void 0;
    let alive = true;
    let timer = null;
    let failures = 0;
    const storageKey = sessionJobKey(ACTIVE_CREATE_JOB_KEY, sessionId);
    async function tick() {
      let current;
      try {
        current = await apiGet("/job?id=" + encodeURIComponent(job.id));
        failures = 0;
      } catch (e) {
        if (!alive || isAbortError(e)) return false;
        failures++;
        if (e && e.status === 404) {
          writeStoredJob(storageKey, null);
          setJob(null);
          loadData();
          showToast("\u4EFB\u52A1\u4E0D\u5B58\u5728\uFF08\u53EF\u80FD\u5DF2\u8FC7\u671F\uFF09", "error");
          return false;
        }
        if (failures >= 5) {
          setJob(null);
          showToast("\u67E5\u8BE2\u4EFB\u52A1\u5931\u8D25\uFF1A" + String(e && e.message || e), "error");
          return false;
        }
        return true;
      }
      if (!alive) return false;
      const activeSnapshot = taskStore.state && taskStore.state.create;
      if (activeSnapshot && activeSnapshot.id === current.id) {
        taskStore.set("create", { id: current.id, status: current.status, stage: current.stage || "", count: current.count, sessionId: current.sessionId || sessionId });
      }
      if (current.status !== "running") {
        writeStoredJob(storageKey, null);
        if (activeSnapshot && activeSnapshot.id === current.id) taskStore.set("create", null);
        setJob(null);
        loadData();
        if (current.status === "done") {
          showToast(current.error ? "\u751F\u6210\u5B8C\u6210\uFF0C\u90E8\u5206\u5931\u8D25\uFF1A" + current.error : "\u751F\u6210\u5B8C\u6210", current.error ? "info" : "success");
        } else if (current.status === "cancelled") {
          showToast("\u4EFB\u52A1\u5DF2\u53D6\u6D88", "info");
        } else {
          showToast(current.error || "\u751F\u6210\u5931\u8D25", "error");
        }
        return false;
      }
      setJob(current);
      return true;
    }
    async function loop() {
      if (!alive) return;
      const cont = await tick();
      if (!alive || !cont) return;
      const delay = failures > 0 ? Math.min(5e3, 700 * Math.pow(2, failures - 1)) : 700;
      timer = setTimeout(loop, delay);
    }
    loop();
    return function() {
      alive = false;
      clearTimeout(timer);
    };
  }, [job && job.id, job && job.status, loadData, showToast, sessionId]);
  useEffect(function() {
    const sid = sessionId || resolveActiveSessionId();
    if (!hydratedRef.current || !sid) return void 0;
    const timer = setTimeout(function() {
      const stored = sessionContextStore.get(sid) || {};
      const latest = history && history[0];
      syncWorkbenchContext({
        workspace: "create",
        mode: stored.mode || "free",
        prompt,
        requirement: stored.requirement || "",
        style,
        aspect,
        resolution,
        count,
        refs: Array.isArray(stored.refs) ? stored.refs : [],
        recentResult: latest ? { id: latest.id, prompt: latest.prompt || "", model: latest.model || "", files: latest.files || [] } : null
      }, sid);
    }, 350);
    return function() {
      clearTimeout(timer);
    };
  }, [sessionId, hydrated, prompt, style, aspect, resolution, count, history]);
  const defaults = state && state.config && state.config.defaults || {};
  const options = state && state.options || {};
  const providerId = state && state.providerId || "ark-seedream";
  const providerInfo = state && state.providers && state.providers.find(function(p) {
    return p.id === providerId;
  }) || {};
  const providerCfg = state && state.config && state.config.providers && state.config.providers[providerId] || {};
  const providerLabel = providerInfo.label || "\u5F53\u524D Provider";
  const hasKey = !!providerCfg.hasKey;
  const noKey = !!state && !hasKey;
  const aspects = Array.isArray(options.aspects) && options.aspects.length ? options.aspects : ASPECTS;
  const resolutions = Array.isArray(options.resolutions) && options.resolutions.length ? options.resolutions : RESOLUTIONS;
  const styles = Array.isArray(options.styles) && options.styles.length ? options.styles : STYLE_PRESETS;
  const styleGroups = options.styleGroups || STYLE_GROUP_LABELS;
  const supportsTransparent = options.supportsTransparent !== false;
  const assistInfo = options.promptAssist || { available: false, model: "" };
  const busy = !!(job && (job.status === "running" || job.status === "submitting"));
  const sessionStored = sessionId ? sessionContextStore.get(sessionId) : null;
  const sessionRefCount = sessionStored && Array.isArray(sessionStored.refs) ? sessionStored.refs.length : 0;
  function applyTemplate(id) {
    setTemplateId(id);
    const tpl = templates.find(function(t) {
      return t.id === id;
    });
    if (!tpl) return;
    if (tpl.prompt) setPrompt(tpl.prompt);
    if (tpl.style !== void 0) setStyle(tpl.style || "");
    if (tpl.aspect && aspects.indexOf(tpl.aspect) >= 0) setAspect(tpl.aspect);
    if (tpl.resolution && resolutions.indexOf(tpl.resolution) >= 0) setResolution(tpl.resolution);
  }
  function runAssist(iteration) {
    if (assist && assist.busy) return;
    if (!assistInfo.available) {
      showToast("DSH \u5F53\u524D\u6CA1\u6709\u53EF\u7528\u7684\u5BF9\u8BDD\u6A21\u578B\uFF0C\u8BF7\u5148\u5728 DSH \u4E2D\u9009\u62E9\u6A21\u578B", "error");
      return;
    }
    const nextIteration = typeof iteration === "number" ? iteration : 0;
    const refs = (sessionStored && Array.isArray(sessionStored.refs) ? sessionStored.refs : []).map(function(r) {
      return {
        type: r.type || "upload",
        role: r.role || "extra",
        slotLabel: r.role || "\u53C2\u8003\u56FE",
        name: r.name || r.label || "",
        description: r.description || ""
      };
    });
    setAssist({ busy: true, iteration: nextIteration, prompt: "", notes: "", error: "", model: assistInfo.model || "" });
    apiPost("/prompt/assist", {
      mode: "free",
      prompt,
      requirement: "",
      style,
      aspect,
      resolution,
      recentResult: history && history[0] ? String(history[0].prompt || "").slice(0, 400) : "",
      refs,
      iteration: nextIteration
    }).then(function(r) {
      setAssist({
        busy: false,
        iteration: nextIteration,
        prompt: r && r.prompt || "",
        notes: r && r.notes || "",
        error: "",
        model: r && r.model || assistInfo.model || ""
      });
    }).catch(function(e) {
      setAssist({ busy: false, iteration: nextIteration, prompt: "", notes: "", error: String(e && e.message || e), model: "" });
    });
  }
  function applyAssist(mode) {
    if (!assist || !assist.prompt) return;
    if (mode === "append") setPrompt(function(prev) {
      return String(prev || "").replace(/\s+$/, "") + "\n" + assist.prompt;
    });
    else setPrompt(assist.prompt);
    setAssist(null);
  }
  async function quickGenerate(overrides) {
    if (busy) return;
    const ov = overrides && typeof overrides === "object" ? overrides : {};
    const text = String(ov.prompt !== void 0 ? ov.prompt : prompt || "").trim();
    const nextAspect = ov.aspect || aspect;
    const nextResolution = ov.resolution || resolution;
    const nextCount = Math.max(1, Math.min(4, Number(ov.count || count) || 1));
    const sid = sessionId || resolveActiveSessionId();
    if (!text) {
      showToast("\u8BF7\u5148\u8F93\u5165\u753B\u9762\u63CF\u8FF0", "error");
      return;
    }
    if (noKey) {
      showToast("\u8FD8\u6CA1\u6709\u914D\u7F6E\u751F\u56FE\u6A21\u578B\uFF0C\u8BF7\u5728\u5B8C\u6574\u5DE5\u4F5C\u53F0\u8BBE\u7F6E\u6A21\u578B", "error");
      return;
    }
    const payload = {
      sessionId: sid,
      mode: "free",
      prompt: text,
      requirement: "",
      style: String(ov.style !== void 0 ? ov.style : style || ""),
      aspect: nextAspect,
      resolution: nextResolution,
      count: nextCount,
      background: transparent ? "transparent" : defaults.background || "opaque",
      watermark: defaults.watermark !== false,
      refs: []
    };
    setJob({ id: "", status: "submitting", stage: "\u51C6\u5907\u63D0\u793A\u8BCD\u2026", items: [], count: nextCount });
    try {
      const previewRes = await apiPost("/workbench/generate/preview", payload);
      if (!previewRes || !previewRes.confirmToken) throw new Error("\u63A5\u53E3\u6CA1\u6709\u8FD4\u56DE\u786E\u8BA4\u4EE4\u724C");
      setJob(null);
      genConfirm.open({
        title: "\u786E\u8BA4\u672C\u6B21\u751F\u6210",
        subtitle: "\u8BF7\u6838\u5BF9\u5C06\u53D1\u9001\u7ED9\u6A21\u578B\u7684\u63D0\u793A\u8BCD\u4E0E\u53C2\u6570\uFF0C\u786E\u8BA4\u540E\u624D\u4F1A\u63D0\u4EA4\u4EFB\u52A1",
        preview: previewRes.preview,
        budget: previewRes.budget || null,
        confirmToken: previewRes.confirmToken,
        confirmLabel: nextCount > 1 ? "\u786E\u8BA4\u5E76\u751F\u6210 " + nextCount + " \u5F20" : "\u786E\u8BA4\u5E76\u751F\u6210",
        onCancel: function() {
          setJob(null);
        },
        onConfirm: async function(token, opts) {
          setJob({ id: "", status: "submitting", stage: "\u63D0\u4EA4\u4EFB\u52A1\u2026", items: [], count: nextCount });
          try {
            const r = await apiPost("/workbench/generate", Object.assign({}, payload, { confirmToken: token, budgetOverride: !!(opts && opts.budgetOverride) }));
            if (!r || !r.jobId) throw new Error("\u63A5\u53E3\u6CA1\u6709\u8FD4\u56DE\u4EFB\u52A1 ID");
            writeStoredJob(sessionJobKey(ACTIVE_CREATE_JOB_KEY, sid), { jobId: r.jobId, count: nextCount, savedAt: Date.now() });
            const next = { id: r.jobId, status: "running", stage: "\u51C6\u5907\u4E2D\u2026", items: [], count: nextCount, sessionId: sid };
            setJob(next);
            taskStore.set("create", { id: r.jobId, status: "running", stage: "\u51C6\u5907\u4E2D\u2026", count: nextCount, sessionId: sid });
          } catch (e) {
            setJob(null);
            throw e;
          }
        }
      });
    } catch (e) {
      setJob(null);
      showToast("\u51C6\u5907\u751F\u6210\u5931\u8D25\uFF1A" + String(e && e.message || e), "error");
    }
  }
  async function cancelJob() {
    const id = job && job.id || "";
    if (!id) return;
    try {
      await apiPost("/job/cancel", { id });
      showToast("\u5DF2\u8BF7\u6C42\u53D6\u6D88", "info");
    } catch (e) {
      showToast("\u53D6\u6D88\u5931\u8D25\uFF1A" + String(e && e.message || e), "error");
    }
  }
  function openFullWorkbench(record, action) {
    if (record && action) {
      setDetail(null);
      mainWorkbenchIntent.set(action, record);
    }
    openMainWorkbenchFromRightbar(function(e) {
      showToast("\u65E0\u6CD5\u6253\u5F00\u5B8C\u6574\u5DE5\u4F5C\u53F0\uFF1A" + String(e && e.message || e), "error");
    });
  }
  function applyRecordParams(record, closeDetail) {
    if (!record) return;
    if (record.prompt) setPrompt(record.prompt);
    if (record.style !== void 0) setStyle(record.style || "");
    if (record.aspect && aspects.indexOf(record.aspect) >= 0) setAspect(record.aspect);
    if (record.resolution && resolutions.indexOf(record.resolution) >= 0) setResolution(record.resolution);
    if (closeDetail) setDetail(null);
    showToast("\u5DF2\u590D\u7528\u63D0\u793A\u8BCD\u4E0E\u53C2\u6570", "success");
  }
  async function runRecordReview(record) {
    if (!record || reviewBusy) return;
    setReviewBusy(record.id);
    try {
      const res = await apiPost("/history/" + encodeURIComponent(record.id) + "/review", { force: true });
      const review = res && res.review ? res.review : null;
      if (review) {
        setHistory(function(prev) {
          return prev.map(function(x) {
            return x.id === record.id ? Object.assign({}, x, { review }) : x;
          });
        });
        setDetail(function(prev) {
          return prev && prev.id === record.id ? Object.assign({}, prev, { review }) : prev;
        });
      }
      showToast("AI \u8BC4\u56FE\u5B8C\u6210", "success");
    } catch (e) {
      showToast("AI \u8BC4\u56FE\u5931\u8D25\uFF1A" + String(e && e.message || e), "error");
    } finally {
      setReviewBusy("");
    }
  }
  async function rerunWithSuggestion(record, promptOverride) {
    if (!record || busy || noKey) return;
    const override = String(promptOverride || record.review && record.review.suggestedPrompt || "").trim();
    const sid = sessionId || resolveActiveSessionId();
    setDetail(null);
    setJob({ id: "", status: "submitting", stage: override ? "\u51C6\u5907\u6309\u5EFA\u8BAE\u91CD\u8DD1\u2026" : "\u51C6\u5907\u91CD\u8BD5\u63D0\u793A\u8BCD\u2026", items: [], count: 1 });
    try {
      const previewRes = await apiPost("/history/" + encodeURIComponent(record.id) + "/retry/preview", {
        sessionId: sid,
        ...override ? { prompt: override } : {}
      });
      if (!previewRes || !previewRes.confirmToken) throw new Error("\u63A5\u53E3\u6CA1\u6709\u8FD4\u56DE\u786E\u8BA4\u4EE4\u724C");
      setJob(null);
      genConfirm.open({
        title: override ? "\u786E\u8BA4\u6309\u5EFA\u8BAE\u91CD\u8DD1" : "\u786E\u8BA4\u91CD\u8BD5\u4EFB\u52A1",
        subtitle: override ? "\u5C06\u4F7F\u7528 AI \u8BC4\u56FE\u5EFA\u8BAE\u7684\u63D0\u793A\u8BCD\u91CD\u65B0\u751F\u6210 1 \u5F20\u56FE\u7247\uFF0C\u8BF7\u6838\u5BF9\u672C\u6B21\u6267\u884C\u7684\u63D0\u793A\u8BCD" : "\u5C06\u4F7F\u7528\u4FDD\u5B58\u7684\u53C2\u6570\u4E0E\u63D0\u793A\u8BCD\u91CD\u65B0\u751F\u6210 1 \u5F20\u56FE\u7247\uFF0C\u8BF7\u6838\u5BF9\u672C\u6B21\u6267\u884C\u7684\u63D0\u793A\u8BCD",
        preview: previewRes.preview,
        budget: previewRes.budget || null,
        confirmToken: previewRes.confirmToken,
        confirmLabel: override ? "\u786E\u8BA4\u6309\u5EFA\u8BAE\u91CD\u8DD1" : "\u786E\u8BA4\u91CD\u8BD5",
        note: "\u91CD\u8BD5\u4F1A\u91CD\u65B0\u8C03\u7528\u6A21\u578B\u751F\u6210 1 \u5F20\u56FE\u7247\uFF0C\u53EF\u80FD\u4EA7\u751F\u8D39\u7528\u3002",
        onCancel: function() {
          setJob(null);
          taskStore.set("create", null);
        },
        onConfirm: async function(token, opts) {
          setJob({ id: "", status: "submitting", stage: "\u63D0\u4EA4\u91CD\u8BD5\u4EFB\u52A1\u2026", items: [], count: 1 });
          try {
            const r = await apiPost("/history/" + encodeURIComponent(record.id) + "/retry", { confirmToken: token, sessionId: sid, budgetOverride: !!(opts && opts.budgetOverride) });
            if (!r || !r.jobId) throw new Error("\u63A5\u53E3\u6CA1\u6709\u8FD4\u56DE\u4EFB\u52A1 ID");
            writeStoredJob(sessionJobKey(ACTIVE_CREATE_JOB_KEY, sid), { jobId: r.jobId, count: 1, savedAt: Date.now() });
            const next = { id: r.jobId, status: "running", stage: override ? "\u6309\u5EFA\u8BAE\u91CD\u8DD1\u4E2D\u2026" : "\u91CD\u8BD5\u4E2D\u2026", items: [], count: 1, sessionId: sid };
            setJob(next);
            taskStore.set("create", { id: r.jobId, status: "running", stage: next.stage, count: 1, sessionId: sid });
            showToast(override ? "\u5DF2\u63D0\u4EA4\u6309\u5EFA\u8BAE\u91CD\u8DD1\u4EFB\u52A1" : "\u5DF2\u63D0\u4EA4\u91CD\u8BD5\u4EFB\u52A1", "info");
          } catch (e) {
            setJob(null);
            taskStore.set("create", null);
            throw e;
          }
        }
      });
    } catch (e) {
      setJob(null);
      taskStore.set("create", null);
      showToast("\u91CD\u8BD5\u51C6\u5907\u5931\u8D25\uFF1A" + String(e && e.message || e), "error");
    }
  }
  async function generateVariant(record) {
    if (!record) return;
    setDetail(null);
    if (record.prompt) setPrompt(record.prompt);
    if (record.style !== void 0) setStyle(record.style || "");
    if (record.aspect && aspects.indexOf(record.aspect) >= 0) setAspect(record.aspect);
    if (record.resolution && resolutions.indexOf(record.resolution) >= 0) setResolution(record.resolution);
    await quickGenerate({ prompt: record.prompt || "", style: record.style || style, aspect: record.aspect || aspect, resolution: record.resolution || resolution, count: 1 });
  }
  function fillRecordToChat(record) {
    if (!record) return;
    const specs = record.files && record.files[0] ? [{ path: historyImagePath(record.id, 0), name: "result-" + String(record.id).slice(-8) }] : [];
    const text = record.fullPrompt || record.apiPrompt || record.prompt || "";
    requestFillChat({ text, fileSpecs: specs }, function() {
    });
  }
  async function toggleFavorite(record) {
    if (!record) return;
    try {
      const res = await apiPost("/history/" + encodeURIComponent(record.id) + "/favorite", { favorite: !record.favorite });
      const updated = res && res.record ? res.record : Object.assign({}, record, { favorite: !record.favorite });
      setHistory(function(prev) {
        return prev.map(function(x) {
          return x.id === record.id ? Object.assign({}, x, updated) : x;
        });
      });
      setDetail(function(prev) {
        return prev && prev.id === record.id ? Object.assign({}, prev, updated) : prev;
      });
      showToast(updated.favorite ? "\u5DF2\u6536\u85CF\u8FD9\u6761\u751F\u6210\u8BB0\u5F55" : "\u5DF2\u53D6\u6D88\u6536\u85CF", "success");
    } catch (e) {
      showToast("\u6536\u85CF\u5931\u8D25\uFF1A" + String(e && e.message || e), "error");
    }
  }
  async function deleteRecord(record) {
    if (!record) return;
    try {
      await apiDelete("/history/" + encodeURIComponent(record.id));
      setHistory(function(prev) {
        return prev.filter(function(x) {
          return x.id !== record.id;
        });
      });
      setDetail(null);
      showToast("\u5DF2\u5220\u9664\u5386\u53F2\u8BB0\u5F55\uFF0C\u56FE\u7247\u5DF2\u79FB\u5165\u56DE\u6536\u7AD9", "success");
    } catch (e) {
      showToast("\u5220\u9664\u5931\u8D25\uFF1A" + String(e && e.message || e), "error");
    }
  }
  async function openRoleRef(record, opts) {
    if (!record) return;
    setDetail(null);
    try {
      const res = await apiGet("/roles?summary=1&limit=200");
      setRoleOptions(Array.isArray(res && res.roles) ? res.roles : []);
      setRoleRefTarget(Object.assign({ record, mode: "ref" }, opts || {}));
    } catch (e) {
      showToast("\u8BFB\u53D6\u89D2\u8272\u5E93\u5931\u8D25\uFF1A" + String(e && e.message || e), "error");
    }
  }
  function openBaselineForDetail(record) {
    const groups = roleUsageOfRecord(record);
    const mainGroup = groups.find(function(g) {
      return g.main;
    }) || groups[0];
    const defaults2 = baselineDefaultsForRecord(record);
    openRoleRef(record, {
      mode: "baseline",
      defaultRoleId: mainGroup && mainGroup.roleId,
      defaultRefRole: defaults2.refRole,
      defaultLabel: defaults2.label
    });
  }
  function copyResourceAddress(record) {
    if (!record) return;
    const address = historyResourceAddress(record.id, 0);
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(address).then(function() {
          showToast("\u5DF2\u590D\u5236\u56FE\u7247\u8D44\u6E90\u5730\u5740", "success");
        }, function() {
          showToast(address, "info");
        });
      } else {
        showToast(address, "info");
      }
    } catch (e) {
      showToast(address, "info");
    }
  }
  const detailNode = detail ? h("div", {
    key: "detail",
    className: "iwb-rb-detail-backdrop",
    onMouseDown: function(e) {
      if (e.target === e.currentTarget) setDetail(null);
    }
  }, h("div", {
    className: "iwb-rb-detail",
    ref: detailRef,
    tabIndex: -1,
    role: "dialog",
    "aria-modal": true,
    "aria-labelledby": "iwb-rb-detail-title"
  }, [
    h("div", { key: "head", className: "iwb-rb-detail-head" }, [
      h("div", { key: "t", className: "iwb-rb-detail-title", id: "iwb-rb-detail-title" }, "\u751F\u6210\u7ED3\u679C"),
      h("button", { key: "x", type: "button", className: "iwb-icon-btn tiny", "aria-label": "\u5173\u95ED\u7ED3\u679C\u8BE6\u60C5", onClick: function() {
        setDetail(null);
      } }, h(Icon, { name: "x", size: 15 }))
    ]),
    h("div", { key: "media", className: "iwb-rb-detail-media" }, [
      h(ResourceImage, {
        key: "im",
        useResource: useResourceHook,
        address: historyResourceAddress(detail.id, 0),
        fallbackPath: historyImagePath(detail.id, 0),
        alt: detail.prompt || "\u751F\u6210\u7ED3\u679C",
        className: "iwb-rb-detail-img"
      })
    ]),
    h("div", { key: "prompt", className: "iwb-rb-detail-prompt" }, detail.fullPrompt || detail.apiPrompt || detail.prompt || "\uFF08\u65E0\u63D0\u793A\u8BCD\uFF09"),
    h("div", { key: "meta", className: "iwb-rb-detail-meta" }, [
      formatTime(detail.updatedAt || detail.createdAt),
      detail.model ? detail.model : "",
      detail.resolution || "",
      detail.aspect || ""
    ].filter(Boolean).join(" \xB7 ")),
    roleUsageText(detail) ? h("div", { key: "roles", className: "iwb-result-roles iwb-rb-detail-roles", title: roleUsageText(detail) }, roleUsageText(detail)) : null,
    detail.review ? h("div", { key: "review", className: "iwb-rb-review" }, [
      h("div", { key: "top", className: "iwb-row" }, [
        h("span", { key: "s", className: cx("iwb-result-review", Number(detail.review.overall) >= 85 ? "good" : Number(detail.review.overall) >= 70 ? "warn" : "bad") }, "AI \u8BC4\u56FE " + (detail.review.overall ?? "-") + " \u5206"),
        detail.review.suggestedPrompt ? h("button", {
          key: "retry",
          type: "button",
          className: "iwb-btn tiny primary",
          disabled: busy || noKey,
          title: "\u4F7F\u7528 AI \u5EFA\u8BAE\u63D0\u793A\u8BCD\u91CD\u65B0\u751F\u6210 1 \u5F20\u56FE\u7247\uFF08\u4F1A\u5148\u5F39\u51FA\u786E\u8BA4\uFF09",
          onClick: function() {
            rerunWithSuggestion(detail);
          }
        }, "\u6309\u5EFA\u8BAE\u91CD\u8DD1") : null
      ]),
      detail.review.issues && detail.review.issues.length ? h("div", { key: "issues", className: "iwb-rb-note" }, "\u95EE\u9898\uFF1A" + detail.review.issues.join("\uFF1B")) : null,
      detail.review.suggestedPrompt ? h("pre", { key: "sp", className: "iwb-role-preview-text iwb-rb-review-prompt" }, detail.review.suggestedPrompt) : null
    ]) : null,
    h("div", { key: "actions", className: "iwb-rb-detail-actions" }, [
      h("button", { key: "reuse", type: "button", className: "iwb-btn tiny primary", onClick: function() {
        applyRecordParams(detail, true);
      } }, "\u590D\u7528\u53C2\u6570"),
      h("button", { key: "modify", type: "button", className: "iwb-btn tiny", title: "\u5728\u5B8C\u6574\u5DE5\u4F5C\u53F0\u6253\u5F00\u4E3A\u5C40\u90E8\u4FEE\u6539", onClick: function() {
        openFullWorkbench(detail, "modify");
      } }, "\u7EE7\u7EED\u4FEE\u6539"),
      h("button", {
        key: "review",
        type: "button",
        className: "iwb-btn tiny",
        disabled: reviewBusy === detail.id || busy,
        title: "\u7528 DSH \u89C6\u89C9\u6A21\u578B\u8BC4\u5BA1\u8FD9\u5F20\u56FE",
        onClick: function() {
          runRecordReview(detail);
        }
      }, reviewBusy === detail.id ? "\u8BC4\u56FE\u4E2D\u2026" : detail.review ? "\u91CD\u65B0\u8BC4\u56FE" : "AI \u8BC4\u56FE"),
      h("button", { key: "variant", type: "button", className: "iwb-btn tiny", disabled: busy || noKey, onClick: function() {
        generateVariant(detail);
      } }, "\u751F\u6210\u53D8\u4F53"),
      h("button", { key: "chat", type: "button", className: "iwb-btn tiny", onClick: function() {
        fillRecordToChat(detail);
      } }, [h(Icon, { key: "i", name: "send", size: 11 }), "\u5E26\u5165\u5BF9\u8BDD"]),
      h("button", { key: "asset", type: "button", className: "iwb-btn tiny", onClick: function() {
        setAssetTarget(detail);
      } }, "\u5B58\u7D20\u6750"),
      h("button", { key: "baseline", type: "button", className: "iwb-btn tiny", title: "\u628A\u8FD9\u5F20\u7ED3\u679C\u8BBE\u4E3A\u89D2\u8272\u7684\u65B0\u57FA\u51C6 / \u4E3B\u53C2\u8003", onClick: function() {
        openBaselineForDetail(detail);
      } }, "\u8BBE\u4E3A\u57FA\u51C6"),
      h("button", { key: "role", type: "button", className: "iwb-btn tiny", onClick: function() {
        openRoleRef(detail);
      } }, "\u89D2\u8272\u53C2\u8003"),
      h("button", { key: "fav", type: "button", className: "iwb-btn tiny", onClick: function() {
        toggleFavorite(detail);
      } }, detail.favorite ? "\u53D6\u6D88\u6536\u85CF" : "\u6536\u85CF"),
      h("button", { key: "res", type: "button", className: "iwb-btn tiny", title: "\u590D\u5236 dsh-resource \u56FE\u7247\u8D44\u6E90\u5730\u5740", onClick: function() {
        copyResourceAddress(detail);
      } }, "\u590D\u5236\u8D44\u6E90\u5730\u5740"),
      h("button", { key: "full", type: "button", className: "iwb-btn tiny", onClick: function() {
        openFullWorkbench(detail, "reuse");
      } }, "\u5B8C\u6574\u5DE5\u4F5C\u53F0"),
      h("button", { key: "del", type: "button", className: "iwb-btn tiny danger", onClick: function() {
        deleteRecord(detail);
      } }, "\u5220\u9664")
    ])
  ])) : null;
  const assistNode = assist ? h("div", { key: "assist", className: cx("iwb-rb-assist", assist.error && "error") }, [
    h("div", { key: "head", className: "iwb-rb-assist-head" }, [
      h("span", { key: "t", className: "iwb-rb-card-title" }, [h(Icon, { key: "i", name: "sparkles", size: 12 }), "AI \u63D0\u793A\u8BCD\u5EFA\u8BAE"]),
      assist.busy ? h("span", { key: "m", className: "iwb-rb-hint" }, "\u601D\u8003\u4E2D\u2026") : assist.model ? h("span", { key: "m", className: "iwb-rb-hint", title: assist.model }, assist.model) : null,
      h("button", { key: "x", type: "button", className: "iwb-icon-btn tiny", "aria-label": "\u5173\u95ED AI \u5EFA\u8BAE", onClick: function() {
        setAssist(null);
      } }, h(Icon, { name: "x", size: 12 }))
    ]),
    assist.busy ? h("div", { key: "loading", className: "iwb-rb-empty" }, [h("span", { key: "s", className: "iwb-spinner" }), "\u6B63\u5728\u6DA6\u8272\u63D0\u793A\u8BCD\u2026"]) : assist.error ? h("div", { key: "body", className: "iwb-rb-assist-body" }, [
      h("div", { key: "e", className: "iwb-rb-error" }, assist.error),
      h("div", { key: "a", className: "iwb-rb-assist-actions" }, [
        h("button", { key: "r", type: "button", className: "iwb-btn tiny primary", onClick: function() {
          runAssist(assist.iteration || 0);
        } }, "\u91CD\u8BD5"),
        h("button", { key: "b", type: "button", className: "iwb-btn tiny", onClick: function() {
          setAssist(null);
        } }, "\u8FD4\u56DE\u7F16\u8F91")
      ])
    ]) : h("div", { key: "body", className: "iwb-rb-assist-body" }, [
      h("div", { key: "p", className: "iwb-rb-assist-prompt" }, assist.prompt),
      assist.notes ? h("div", { key: "n", className: "iwb-rb-note" }, assist.notes) : null,
      h("div", { key: "a", className: "iwb-rb-assist-actions" }, [
        h("button", { key: "replace", type: "button", className: "iwb-btn tiny primary", onClick: function() {
          applyAssist("replace");
        } }, "\u66FF\u6362"),
        h("button", { key: "append", type: "button", className: "iwb-btn tiny", onClick: function() {
          applyAssist("append");
        } }, "\u8FFD\u52A0"),
        h("button", { key: "again", type: "button", className: "iwb-btn tiny", onClick: function() {
          runAssist((assist.iteration || 0) + 1);
        } }, "\u6362\u4E00\u7248")
      ])
    ])
  ]) : null;
  return h("div", { className: "iwb-root iwb-rb-root" }, [
    h("header", { key: "head", className: "iwb-rb-head" }, [
      h("div", { key: "title", className: "iwb-rb-title" }, [
        h(Icon, { key: "i", name: "image", size: 15 }),
        h("span", { key: "t", className: "iwb-rb-title-text" }, "\u56FE\u7247\u5DE5\u4F5C\u53F0"),
        h("span", { key: "s", className: "iwb-rb-session" }, sessionId ? "\u5F53\u524D\u4F1A\u8BDD" : "\u672A\u7ED1\u5B9A\u4F1A\u8BDD")
      ]),
      h("div", { key: "actions", className: "iwb-rb-head-actions" }, [
        h("button", {
          key: "refresh",
          type: "button",
          className: "iwb-icon-btn tiny",
          title: "\u5237\u65B0\u6570\u636E",
          "aria-label": "\u5237\u65B0\u6570\u636E",
          onClick: loadData
        }, h(Icon, { name: "refresh", size: 14 })),
        h("button", {
          key: "full",
          type: "button",
          className: "iwb-btn tiny",
          title: "\u6253\u5F00\u5B8C\u6574\u5DE5\u4F5C\u53F0",
          onClick: function() {
            openFullWorkbench(null, "");
          }
        }, [h(Icon, { key: "i", name: "expand", size: 13 }), "\u5B8C\u6574"])
      ])
    ]),
    h("div", { key: "scroll", className: "iwb-rb-scroll" }, [
      dataWarnings.length ? h("div", { key: "data-warnings", className: "iwb-rb-error" }, dataWarnings.join("\uFF1B")) : null,
      error ? h("div", { key: "err", className: "iwb-rb-error" }, [
        h("span", { key: "t" }, "\u52A0\u8F7D\u5931\u8D25\uFF1A" + error),
        h("button", { key: "b", type: "button", className: "iwb-btn tiny", onClick: loadData }, "\u91CD\u8BD5")
      ]) : null,
      h("section", { key: "quick", className: "iwb-rb-card" }, [
        h("div", { key: "h", className: "iwb-rb-card-head" }, [
          h("div", { key: "t", className: "iwb-rb-card-title" }, [h(Icon, { key: "i", name: "sparkles", size: 13 }), "\u5FEB\u901F\u521B\u4F5C"]),
          h("span", { key: "s", className: cx("iwb-rb-hint", noKey && "warn") }, noKey ? "\u672A\u914D\u7F6E\u6A21\u578B" : providerLabel)
        ]),
        assistNode || h("textarea", {
          key: "p",
          className: "iwb-input iwb-rb-prompt",
          rows: 3,
          value: prompt,
          placeholder: "\u63CF\u8FF0\u4F60\u60F3\u751F\u6210\u7684\u753B\u9762\uFF0C\u4F8B\u5982\uFF1A\u96E8\u591C\u9713\u8679\u8857\u9053\u4E0A\u7684\u94F6\u53D1\u5C11\u5973\u2026",
          "aria-label": "\u5FEB\u901F\u521B\u4F5C\u753B\u9762\u63CF\u8FF0",
          onChange: function(e) {
            setPrompt(e.target.value);
          },
          onKeyDown: function(e) {
            if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
              e.preventDefault();
              quickGenerate();
            }
          }
        }),
        assistNode ? null : h("div", { key: "tools", className: "iwb-rb-prompt-tools" }, [
          h("button", {
            key: "ai",
            type: "button",
            className: "iwb-btn tiny iwb-rb-ai",
            disabled: !assistInfo.available || !!(assist && assist.busy),
            title: assistInfo.available ? "\u4F7F\u7528 " + (assistInfo.model || "DSH \u5BF9\u8BDD\u6A21\u578B") + " \u4F18\u5316\u63D0\u793A\u8BCD" : "\u5F53\u524D\u6CA1\u6709\u53EF\u7528\u7684 DSH \u5BF9\u8BDD\u6A21\u578B",
            onClick: function() {
              runAssist(0);
            }
          }, [h(Icon, { key: "i", name: "sparkles", size: 12 }), prompt.trim() ? "AI \u4F18\u5316" : "AI \u5E2E\u5199"]),
          templates.length ? h("select", {
            key: "tpl",
            className: "iwb-input small iwb-rb-tpl",
            value: templateId,
            "aria-label": "\u63D0\u793A\u8BCD\u6A21\u677F",
            onChange: function(e) {
              applyTemplate(e.target.value);
            }
          }, [h("option", { key: "", value: "" }, "\u63D0\u793A\u8BCD\u6A21\u677F"), templates.map(function(t) {
            return h("option", { key: t.id, value: t.id }, (t.favorite ? "\u2605 " : "") + (t.name || "\u672A\u547D\u540D\u6A21\u677F"));
          })]) : null
        ]),
        h("div", { key: "opts", className: "iwb-rb-opts" }, [
          h("label", { key: "st", className: "iwb-rb-opt" }, [
            h("span", { key: "l" }, "\u753B\u98CE"),
            h("select", {
              key: "s",
              className: "iwb-input small",
              value: style,
              "aria-label": "\u753B\u98CE\u9884\u8BBE",
              onChange: function(e) {
                setStyle(e.target.value);
              }
            }, styleOptionNodes(styles, styleGroups))
          ]),
          h("label", { key: "a", className: "iwb-rb-opt" }, [
            h("span", { key: "l" }, "\u753B\u5E45"),
            h("select", {
              key: "s",
              className: "iwb-input small",
              value: aspect,
              "aria-label": "\u753B\u5E45",
              onChange: function(e) {
                setAspect(e.target.value);
              }
            }, aspects.map(function(a) {
              return h("option", { key: a, value: a }, a);
            }))
          ]),
          h("label", { key: "r", className: "iwb-rb-opt" }, [
            h("span", { key: "l" }, "\u5206\u8FA8\u7387"),
            h("select", {
              key: "s",
              className: "iwb-input small",
              value: resolution,
              "aria-label": "\u5206\u8FA8\u7387",
              onChange: function(e) {
                setResolution(e.target.value);
              }
            }, resolutions.map(function(r) {
              return h("option", { key: r, value: r }, r);
            }))
          ]),
          h("label", { key: "c", className: "iwb-rb-opt" }, [
            h("span", { key: "l" }, "\u5F20\u6570"),
            h("select", {
              key: "s",
              className: "iwb-input small",
              value: String(count),
              "aria-label": "\u751F\u6210\u5F20\u6570",
              onChange: function(e) {
                setCount(Math.max(1, Math.min(4, Number(e.target.value) || 1)));
              }
            }, [1, 2, 3, 4].map(function(n) {
              return h("option", { key: n, value: String(n) }, n + " \u5F20");
            }))
          ])
        ]),
        h("div", { key: "row", className: "iwb-rb-generate-row" }, [
          supportsTransparent ? h("label", { key: "t", className: "iwb-rb-check" }, [
            h("input", { type: "checkbox", checked: transparent, onChange: function(e) {
              setTransparent(e.target.checked);
            } }),
            "\u900F\u660E\u80CC\u666F"
          ]) : h("span", { key: "spacer", className: "iwb-rb-spacer" }),
          h("button", {
            key: "go",
            type: "button",
            className: "iwb-btn primary iwb-rb-gen",
            disabled: busy || !prompt.trim() || noKey,
            onClick: function() {
              quickGenerate();
            }
          }, [
            busy ? h("span", { key: "s", className: "iwb-spinner" }) : h(Icon, { key: "i", name: "sparkles", size: 13 }),
            busy ? "\u751F\u6210\u4E2D\u2026" : "\u751F\u6210"
          ])
        ]),
        sessionRefCount > 0 ? h("div", { key: "refwarn", className: "iwb-rb-refwarn" }, [
          h(Icon, { key: "i", name: "layers", size: 11 }),
          "\u5F53\u524D\u4F1A\u8BDD\u6709 " + sessionRefCount + " \u5F20\u53C2\u8003\u56FE\uFF1B\u5FEB\u901F\u521B\u4F5C\u4EC5\u4F7F\u7528\u81EA\u7531\u6A21\u5F0F\uFF0C\u9700\u8981\u5E26\u5165\u53C2\u8003\u56FE\u8BF7\u6253\u5F00\u5B8C\u6574\u5DE5\u4F5C\u53F0\u3002"
        ]) : null,
        h("div", { key: "foot", className: "iwb-rb-note" }, noKey ? "\u8BF7\u5148\u5728\u5B8C\u6574\u5DE5\u4F5C\u53F0\u914D\u7F6E\u751F\u56FE\u6A21\u578B" : "\u5FEB\u901F\u521B\u4F5C\u4F7F\u7528\u81EA\u7531\u521B\u4F5C\u6A21\u5F0F\uFF1B\u6362\u88C5\u3001\u5C40\u90E8\u4FEE\u6539\u3001\u89D2\u8272\u51FA\u6F14\u8BF7\u6253\u5F00\u5B8C\u6574\u5DE5\u4F5C\u53F0")
      ]),
      job ? h("section", { key: "job", className: "iwb-rb-card iwb-rb-job" }, [
        h("div", { key: "head", className: "iwb-rb-job-head" }, [
          h("div", { key: "t", className: "iwb-rb-card-title" }, [
            job.status === "running" || job.status === "submitting" ? h("span", { key: "s", className: "iwb-spinner" }) : h(Icon, { key: "i", name: "image", size: 13 }),
            job.stage || (job.status === "running" ? "\u751F\u6210\u4E2D\u2026" : "\u5904\u7406\u4E2D\u2026")
          ]),
          busy && job.id ? h("button", { key: "c", type: "button", className: "iwb-btn tiny danger", onClick: cancelJob }, "\u53D6\u6D88") : null
        ]),
        h("div", { key: "meta", className: "iwb-rb-job-meta" }, [
          job.count ? job.count + " \u5F20" : "",
          job.id ? job.id.slice(0, 20) : ""
        ].filter(Boolean).join(" \xB7 "))
      ]) : null,
      h("section", { key: "results", className: "iwb-rb-card iwb-rb-results-card" }, [
        h("div", { key: "head", className: "iwb-rb-card-head" }, [
          h("div", { key: "t", className: "iwb-rb-card-title" }, [h(Icon, { key: "i", name: "image", size: 13 }), "\u6700\u8FD1\u751F\u6210"]),
          history.length ? h("span", { key: "s", className: "iwb-rb-hint" }, history.length + " \u6761") : null
        ]),
        loading && !history.length ? h("div", { key: "load", className: "iwb-rb-empty" }, [
          h("span", { key: "s", className: "iwb-spinner" }),
          "\u8BFB\u53D6\u4E2D\u2026"
        ]) : history.length ? h("div", { key: "grid", className: "iwb-rb-grid" }, history.map(function(record) {
          return h("div", { key: record.id, className: "iwb-rb-item" }, [
            h("button", {
              key: "img",
              type: "button",
              className: "iwb-rb-thumb",
              title: record.prompt || "\u67E5\u770B\u8BE6\u60C5\u4E0E\u64CD\u4F5C",
              onClick: function() {
                setDetail(record);
              }
            }, h(ResourceImage, {
              useResource: useResourceHook,
              address: historyResourceAddress(record.id, 0),
              fallbackPath: historyImagePath(record.id, 0),
              alt: record.prompt || "\u751F\u6210\u7ED3\u679C",
              className: "iwb-rb-img"
            })),
            h("div", { key: "act", className: "iwb-rb-item-actions" }, [
              h("button", {
                key: "detail",
                type: "button",
                className: "iwb-btn tiny",
                title: "\u67E5\u770B\u8BE6\u60C5\u4E0E\u64CD\u4F5C",
                onClick: function() {
                  setDetail(record);
                }
              }, "\u8BE6\u60C5"),
              h("button", {
                key: "chat",
                type: "button",
                className: "iwb-btn tiny",
                title: "\u5E26\u5165\u5F53\u524D\u5BF9\u8BDD\u8F93\u5165\u6846",
                onClick: function() {
                  fillRecordToChat(record);
                }
              }, [h(Icon, { key: "i", name: "send", size: 11 }), "\u5E26\u5165\u5BF9\u8BDD"])
            ])
          ]);
        })) : h("div", { key: "empty", className: "iwb-rb-empty" }, [
          h(Icon, { key: "i", name: "image", size: 22 }),
          h("span", { key: "t" }, "\u8FD8\u6CA1\u6709\u751F\u6210\u7ED3\u679C"),
          h("button", { key: "b", type: "button", className: "iwb-btn tiny", onClick: function() {
            openFullWorkbench(null, "");
          } }, "\u6253\u5F00\u5B8C\u6574\u5DE5\u4F5C\u53F0")
        ])
      ])
    ]),
    detailNode,
    h(GenerateConfirmModal, {
      key: "confirm",
      request: genConfirm.request,
      busy: genConfirm.busy,
      error: genConfirm.error,
      onCancel: genConfirm.cancel,
      onConfirm: genConfirm.confirm
    }),
    assetTarget ? h(SaveHistoryAssetModal, {
      key: "save-asset",
      record: assetTarget,
      toast: showToast,
      onClose: function() {
        setAssetTarget(null);
      }
    }) : null,
    roleRefTarget && roleRefTarget.record ? h(HistoryToRoleRefModal, {
      key: "role-ref",
      record: roleRefTarget.record,
      mode: roleRefTarget.mode || "ref",
      defaultRoleId: roleRefTarget.defaultRoleId || "",
      defaultRefRole: roleRefTarget.defaultRefRole || "",
      defaultLabel: roleRefTarget.defaultLabel || "",
      roles: roleOptions,
      toast: showToast,
      onClose: function() {
        setRoleRefTarget(null);
      },
      onSaved: function() {
      }
    }) : null,
    toast ? h("div", { key: "toast", className: cx("iwb-toast", toast.kind) }, toast.message) : null
  ]);
}

// src/client/workbench/Tools.js
function readToolArg(args, key) {
  try {
    if (!args) return "";
    if (typeof args.text === "function") return args.text(key) || "";
    if (typeof args[key] === "string") return args[key];
  } catch (e) {
  }
  return "";
}
function ToolImageThumb(props) {
  const url = useBlobUrl(historyImagePath(props.id, props.index || 0));
  if (!url) return h("div", { className: "iwb-tool-thumb-ph" }, h("span", { className: "iwb-spinner" }));
  return h("img", { src: url, alt: props.alt || "\u751F\u6210\u7ED3\u679C", className: "iwb-tool-thumb-img" });
}
function WorkbenchToolRow(props) {
  const phase = props && props.phase;
  const block = props && props.block;
  const meta = block && block.meta || {};
  const tool = meta.workbenchTool || "";
  const action = meta.action || "";
  const titleMap = {
    role_manage: { list: "\u89D2\u8272\u5E93", get: "\u89D2\u8272\u8BBE\u5B9A", create: "\u521B\u5EFA\u89D2\u8272", update: "\u66F4\u65B0\u89D2\u8272", favorite: "\u6536\u85CF\u89D2\u8272", generate: "\u751F\u6210\u89D2\u8272\u53C2\u8003\u56FE", consistency: "\u89D2\u8272\u4E00\u81F4\u6027\u6D4B\u8BD5", addRefFromHistory: "\u8BBE\u4E3A\u89D2\u8272\u53C2\u8003\u56FE", rollback: "\u56DE\u6EDA\u89D2\u8272\u7248\u672C" },
    asset_manage: { extract: "\u63D0\u53D6\u7D20\u6750", saveHistory: "\u4FDD\u5B58\u5230\u7D20\u6750\u5E93", use: "\u6807\u8BB0\u7D20\u6750\u4F7F\u7528" },
    image_batch_generate: { "": "\u6279\u91CF\u751F\u56FE" },
    workbench_draft_update: { "": "\u66F4\u65B0\u5DE5\u4F5C\u53F0\u8349\u7A3F" },
    image_history: { "": "\u67E5\u8BE2\u751F\u6210\u5386\u53F2" },
    image_review: { "": "AI \u8BC4\u56FE" },
    reference_analyze: { "": "\u53C2\u8003\u56FE\u7406\u89E3" },
    reference_save_asset: { "": "\u4FDD\u5B58\u53C2\u8003\u7D20\u6750" },
    project_manage: { list: "\u9879\u76EE\u5217\u8868", get: "\u9879\u76EE\u8BBE\u5B9A", create: "\u521B\u5EFA\u9879\u76EE", update: "\u66F4\u65B0\u9879\u76EE", delete: "\u5220\u9664\u9879\u76EE", set_active: "\u5207\u6362\u9879\u76EE", clear_active: "\u53D6\u6D88\u9879\u76EE" },
    storyboard_manage: { list: "\u5206\u955C\u5217\u8868", get: "\u5206\u955C\u8BE6\u60C5", add_shots: "\u6DFB\u52A0\u955C\u5934", update_shot: "\u66F4\u65B0\u955C\u5934", remove_shot: "\u5220\u9664\u955C\u5934", attach_result: "\u56DE\u586B\u955C\u5934\u7ED3\u679C", apply_shot: "\u8F7D\u5165\u955C\u5934" }
  };
  const toolTitle = tool === "image_batch_generate" ? "\u6279\u91CF\u751F\u56FE" : titleMap[tool] && titleMap[tool][action] || (tool === "role_manage" ? "\u89D2\u8272\u64CD\u4F5C" : tool === "asset_manage" ? "\u7D20\u6750\u64CD\u4F5C" : tool ? "\u56FE\u7247\u5DE5\u4F5C\u53F0" : "\u56FE\u7247\u5DE5\u4F5C\u53F0");
  const prompt = meta.apiPrompt || meta.fullPrompt || meta.prompt || "";
  if (phase === "preparing") {
    return h("div", { className: "iwb-toolcard" }, [
      h("div", { key: "h", className: "iwb-tool-head" }, [h(Icon, { key: "i", name: "sparkles", size: 14 }), "\u51C6\u5907" + toolTitle + "\u2026"])
    ]);
  }
  if (phase === "start") {
    return h("div", { className: "iwb-toolcard" }, [
      h("div", { key: "h", className: "iwb-tool-head" }, [h("span", { key: "s", className: "iwb-spinner" }), "\u6B63\u5728\u6267\u884C" + toolTitle + "\u2026"]),
      prompt ? h("div", { key: "p", className: "iwb-tool-prompt" }, prompt) : null
    ]);
  }
  if (phase !== "result") return null;
  if (meta.pending || meta.requiresConfirmation) {
    const prompts = Array.isArray(meta.prompts) ? meta.prompts : [];
    return h("div", { className: "iwb-toolcard pending" }, [
      h("div", { key: "h", className: "iwb-tool-head" }, [h(Icon, { key: "i", name: "sparkles", size: 14 }), "\u7B49\u5F85\u786E\u8BA4 \xB7 " + toolTitle]),
      prompt ? h("div", { key: "p", className: "iwb-tool-prompt" }, prompt) : null,
      prompts.length ? h("div", { key: "ps", className: "iwb-tool-prompts" }, prompts.map(function(item, i) {
        return h("div", { key: i, className: "iwb-tool-prompt" }, i + 1 + ". " + (item.apiPrompt || item.fullPrompt || item.prompt || ""));
      })) : null,
      h("div", { key: "m", className: "iwb-tool-msg warn" }, meta.message || "\u8BF7\u5728\u5BF9\u8BDD\u4E2D\u786E\u8BA4\u540E\u7EE7\u7EED\u6267\u884C"),
      meta.model ? h("div", { key: "f", className: "iwb-tool-foot" }, meta.model) : null
    ]);
  }
  if (meta.ok === false) {
    const message = meta.error || meta.jobError || meta.message || (block && block.isError ? String(block.error || "\u64CD\u4F5C\u5931\u8D25") : "\u64CD\u4F5C\u5931\u8D25");
    return h("div", { className: "iwb-toolcard error" }, [
      h("div", { key: "h", className: "iwb-tool-head" }, [h(Icon, { key: "i", name: "x", size: 14 }), toolTitle + "\u672A\u5B8C\u6210"]),
      h("div", { key: "m", className: "iwb-tool-msg error" }, message)
    ]);
  }
  const images = Array.isArray(meta.images) ? meta.images : [];
  const entries = Array.isArray(meta.items) ? meta.items : [];
  const summary = [];
  if (meta.role && meta.role.name) summary.push("\u89D2\u8272\uFF1A" + meta.role.name);
  if (meta.entry && meta.entry.name) summary.push("\u7D20\u6750\uFF1A" + meta.entry.name + (meta.category ? "\uFF08" + meta.category + "\uFF09" : ""));
  if (meta.jobId) summary.push("\u4EFB\u52A1 " + String(meta.jobId).slice(0, 18) + (meta.jobStatus || meta.status ? " \xB7 " + (meta.jobStatus || meta.status) : ""));
  if (meta.count && tool === "image_batch_generate") summary.push(meta.count + " \u9879");
  if (meta.count && action === "consistency") summary.push(meta.count + " \u4E2A\u6D4B\u8BD5\u573A\u666F");
  return h("div", { className: "iwb-toolcard" }, [
    h("div", { key: "h", className: "iwb-tool-head" }, [h(Icon, { key: "i", name: "sparkles", size: 14 }), toolTitle + "\u5B8C\u6210"]),
    images.length ? h("div", { key: "imgs", className: "iwb-tool-media-grid" }, images.map(function(id) {
      return h("div", { key: id, className: "iwb-tool-thumb" }, h(ToolImageThumb, { id, alt: prompt || toolTitle }));
    })) : null,
    summary.length ? h("div", { key: "sum", className: "iwb-tool-summary" }, summary.join(" \xB7 ")) : null,
    prompt ? h("div", { key: "p", className: "iwb-tool-prompt" }, prompt) : null,
    entries.length ? h("div", { key: "items", className: "iwb-tool-items" }, entries.slice(0, 6).map(function(x) {
      return h("span", { key: x.id || x.name, className: "iwb-tool-item" }, (x.favorite ? "\u2605 " : "") + (x.name || x.id || "\u89D2\u8272"));
    })) : null,
    meta.message || meta.summary ? h("div", { key: "m", className: "iwb-tool-msg" }, meta.message || meta.summary) : null,
    meta.model || (meta.roleId || meta.role && meta.role.id) ? h("div", { key: "f", className: "iwb-tool-foot" }, [
      meta.model ? meta.model + " \xB7 " : "",
      meta.roleId || meta.role && meta.role.id ? String(meta.roleId || meta.role.id).slice(0, 18) : ""
    ].join("")) : null
  ]);
}
function ImageGenRow(props) {
  const phase = props && props.phase;
  const block = props && props.block;
  const args = props && props.args;
  const meta = block && block.meta || {};
  const prompt = meta.apiPrompt || meta.fullPrompt || readToolArg(args, "prompt") || meta.prompt || "";
  const id = meta.id || "";
  const ok = phase === "result" ? meta.ok !== false && !!id : false;
  const urlPath = ok ? historyImagePath(id, 0) : "";
  const url = useBlobUrl(urlPath);
  if (phase === "preparing") {
    return h("div", { className: "iwb-toolcard" }, [h("div", { key: "h", className: "iwb-tool-head" }, [h(Icon, { key: "i", name: "sparkles", size: 14 }), "\u51C6\u5907\u751F\u6210\u56FE\u7247\u2026"])]);
  }
  if (phase === "start") {
    return h("div", { className: "iwb-toolcard" }, [
      h("div", { key: "h", className: "iwb-tool-head" }, [h("span", { key: "s", className: "iwb-spinner" }), "\u6B63\u5728\u751F\u6210\u56FE\u7247\u2026"]),
      prompt ? h("div", { key: "p", className: "iwb-tool-prompt" }, prompt) : null
    ]);
  }
  if (phase === "result") {
    if (meta.requiresConfirmation || meta.pending) {
      const pendingPrompt = meta.apiPrompt || meta.fullPrompt || prompt;
      return h("div", { className: "iwb-toolcard pending" }, [
        h("div", { key: "h", className: "iwb-tool-head" }, [h(Icon, { key: "i", name: "sparkles", size: 14 }), "\u7B49\u5F85\u786E\u8BA4\u63D0\u793A\u8BCD"]),
        pendingPrompt ? h("div", { key: "p", className: "iwb-tool-prompt" }, pendingPrompt) : null,
        h("div", { key: "m", className: "iwb-tool-msg warn" }, meta.message || "\u8BF7\u5728\u5BF9\u8BDD\u4E2D\u786E\u8BA4\u63D0\u793A\u8BCD\u540E\u7EE7\u7EED\u751F\u6210"),
        meta.model ? h("div", { key: "f", className: "iwb-tool-foot" }, meta.model) : null
      ]);
    }
    if (!ok) {
      const message = meta.message || (block && block.isError ? String(block.error || "\u751F\u6210\u5931\u8D25") : "\u6CA1\u6709\u751F\u6210\u56FE\u7247");
      return h("div", { className: "iwb-toolcard error" }, [
        h("div", { key: "h", className: "iwb-tool-head" }, [h(Icon, { key: "i", name: "x", size: 14 }), "\u56FE\u7247\u672A\u751F\u6210"]),
        h("div", { key: "m", className: "iwb-tool-msg error" }, message)
      ]);
    }
    return h("div", { className: "iwb-toolcard" }, [
      h("div", { key: "h", className: "iwb-tool-head" }, [h(Icon, { key: "i", name: "sparkles", size: 14 }), "\u5DF2\u751F\u6210\u56FE\u7247"]),
      url ? h("div", { key: "m", className: "iwb-tool-media" }, h("img", { src: url, alt: prompt || "\u751F\u6210\u56FE\u7247" })) : h("div", { key: "l", className: "iwb-tool-msg" }, "\u56FE\u7247\u52A0\u8F7D\u4E2D\u2026"),
      h("div", { key: "p", className: "iwb-tool-prompt" }, prompt),
      h("div", { key: "f", className: "iwb-tool-foot" }, [
        meta.model ? meta.model + " \xB7 " : "",
        id ? id.slice(0, 18) : ""
      ].join(""))
    ]);
  }
  return null;
}

// src/client/modals/DraftDiffModal.js
function slotLabel2(slot) {
  const map = { base: "\u539F\u56FE", character: "\u89D2\u8272", outfit: "\u670D\u9970", pose: "\u59FF\u52BF", scene: "\u573A\u666F", prop: "\u9053\u5177", extra: "\u8865\u5145" };
  return map[slot] || slot || "\u53C2\u8003";
}
function DraftDiffModal(props) {
  const change = props.change || null;
  const busy = !!props.busy;
  const onClose = props.onClose;
  const onUndo = props.onUndo;
  const dialogRef = useRef(null);
  useDialogA11y(!!change, onClose, dialogRef);
  if (!change) return null;
  const fields = Array.isArray(change.fields) ? change.fields : [];
  const refs = change.refs || {};
  const added = Array.isArray(refs.added) ? refs.added : [];
  const removed = Array.isArray(refs.removed) ? refs.removed : [];
  const moved = Array.isArray(refs.moved) ? refs.moved : [];
  const conflicts = Array.isArray(change.conflicts) ? change.conflicts : [];
  const hasRefs = added.length || removed.length || moved.length;
  return h("div", {
    className: "iwb-modal-overlay",
    onMouseDown: function(e) {
      if (e.target === e.currentTarget && !busy) onClose();
    }
  }, h("div", { className: "iwb-modal iwb-diff-modal", ref: dialogRef, tabIndex: -1, role: "dialog", "aria-modal": true, "aria-labelledby": "iwb-diff-title" }, [
    h("div", { key: "head", className: "iwb-modal-head" }, [
      h("div", { key: "t" }, [
        h("div", { key: "a", id: "iwb-diff-title", className: "iwb-modal-title" }, change.kind === "undo" ? "Agent \u8349\u7A3F\u64A4\u9500\u5DEE\u5F02" : "Agent \u8349\u7A3F\u4FEE\u6539\u5DEE\u5F02"),
        h("div", { key: "b", className: "iwb-modal-sub" }, change.summary || "\u8349\u7A3F\u53D8\u66F4")
      ]),
      h("button", { key: "x", type: "button", className: "iwb-icon-btn", "aria-label": "\u5173\u95ED\u5DEE\u5F02\u9884\u89C8", disabled: busy, onClick: onClose, title: "\u5173\u95ED" }, h(Icon, { name: "x", size: 18 }))
    ]),
    h("div", { key: "body", className: "iwb-modal-body iwb-diff-body" }, [
      conflicts.length ? h("div", { key: "conflicts", className: "iwb-diff-conflicts" }, [
        h("div", { key: "t", className: "iwb-review-block-title" }, "\u51B2\u7A81 / \u6CE8\u610F"),
        conflicts.map(function(c, i) {
          return h("div", { key: c.code + ":" + i, className: "iwb-validation" }, c.message);
        })
      ]) : null,
      fields.length ? h("div", { key: "fields", className: "iwb-diff-fields" }, fields.map(function(f) {
        return h("div", { key: f.field, className: "iwb-diff-field" }, [
          h("div", { key: "l", className: "iwb-diff-field-label" }, f.label || f.field),
          h("div", { key: "vals", className: "iwb-diff-field-vals" }, [
            h("div", { key: "b", className: "iwb-diff-before" }, [h("span", { key: "t", className: "iwb-diff-tag" }, "\u4E4B\u524D"), h("pre", { key: "p" }, f.before || "\uFF08\u65E0\uFF09")]),
            h("div", { key: "a", className: "iwb-diff-after" }, [h("span", { key: "t", className: "iwb-diff-tag" }, "\u4E4B\u540E"), h("pre", { key: "p" }, f.after || "\uFF08\u65E0\uFF09")])
          ])
        ]);
      })) : null,
      hasRefs ? h("div", { key: "refs", className: "iwb-diff-refs" }, [
        h("div", { key: "t", className: "iwb-review-block-title" }, "\u53C2\u8003\u56FE\u53D8\u66F4"),
        added.map(function(r, i) {
          return h("div", { key: "a:" + i, className: "iwb-diff-ref-row" }, [
            h("span", { key: "tag", className: "iwb-pill ok" }, "+ \u65B0\u589E"),
            h("span", { key: "slot", className: "iwb-pill" }, slotLabel2(r.slot)),
            h("span", { key: "label" }, r.label || r.type || "\u53C2\u8003\u56FE")
          ]);
        }),
        removed.map(function(r, i) {
          return h("div", { key: "r:" + i, className: "iwb-diff-ref-row" }, [
            h("span", { key: "tag", className: "iwb-pill lock" }, "\u2212 \u79FB\u9664"),
            h("span", { key: "slot", className: "iwb-pill" }, slotLabel2(r.slot)),
            h("span", { key: "label" }, r.label || r.type || "\u53C2\u8003\u56FE")
          ]);
        }),
        moved.map(function(r, i) {
          return h("div", { key: "m:" + i, className: "iwb-diff-ref-row" }, [
            h("span", { key: "tag", className: "iwb-pill" }, "\u2192 \u79FB\u52A8"),
            h("span", { key: "slot" }, slotLabel2(r.from) + " \u2192 " + slotLabel2(r.to)),
            h("span", { key: "label" }, r.label || "\u53C2\u8003\u56FE")
          ]);
        })
      ]) : null,
      !fields.length && !hasRefs && !conflicts.length ? h("div", { key: "empty", className: "iwb-review-state" }, "\u8349\u7A3F\u5B57\u6BB5\u503C\u6CA1\u6709\u53D8\u5316") : null
    ]),
    h("div", { key: "foot", className: "iwb-modal-foot" }, [
      h("div", { key: "note", className: "iwb-foot-note" }, "\u5DEE\u5F02\u6765\u81EA DSH Agent \u5BF9\u5F53\u524D\u4F1A\u8BDD\u8349\u7A3F\u7684\u4FEE\u6539\uFF1B\u53EF\u968F\u65F6\u64A4\u9500\u6700\u8FD1\u4E00\u6B21\u4FEE\u6539\uFF0C\u4E0D\u4F1A\u89E6\u53D1\u4ED8\u8D39\u751F\u6210\u3002"),
      h("div", { key: "acts", className: "iwb-row" }, [
        onUndo ? h("button", { key: "undo", type: "button", className: cx("iwb-btn", "small"), disabled: busy, onClick: onUndo }, busy ? "\u64A4\u9500\u4E2D\u2026" : change.kind === "undo" ? "\u7EE7\u7EED\u64A4\u9500" : "\u64A4\u9500\u8FD9\u6B21\u4FEE\u6539") : null,
        h("button", { key: "close", type: "button", className: "iwb-btn primary small", onClick: onClose }, "\u5173\u95ED")
      ])
    ])
  ]));
}

// src/client/modals/GlobalSearchModal.js
var FILTERS = [
  ["all", "\u5168\u90E8"],
  ["history", "\u5386\u53F2"],
  ["assets", "\u7D20\u6750"],
  ["roles", "\u89D2\u8272"],
  ["roleVersions", "\u7248\u672C"],
  ["shots", "\u955C\u5934"]
];
var GROUPS = [
  ["history", "\u751F\u6210\u5386\u53F2"],
  ["assets", "\u672C\u5730\u7D20\u6750"],
  ["roles", "\u89D2\u8272"],
  ["roleVersions", "\u89D2\u8272\u7248\u672C"],
  ["shots", "\u5206\u955C\u955C\u5934"]
];
var EXAMPLES = [
  "\u4E0A\u6B21\u90A3\u5F20\u84DD\u8272\u548C\u670D\u96E8\u666F",
  "\u8FD8\u6CA1\u7528\u8FC7\u7684\u670D\u88C5\u7D20\u6750",
  "\u8FD9\u4E2A\u89D2\u8272\u54EA\u4E2A\u7248\u672C\u7684\u8138\u6700\u7A33\u5B9A",
  "\u4E0A\u5468\u90A3\u7EC4\u80F6\u7247\u98CE\u53C2\u6570"
];
function itemCoverPath(item) {
  const cover = item && item.cover ? item.cover : {};
  if (cover.kind === "history") return historyImagePath(cover.id, cover.index || 0);
  if (cover.kind === "asset") {
    return libraryPath({
      category: cover.category,
      id: cover.id,
      cover: cover.file || "",
      images: cover.file ? [{ file: cover.file }] : []
    });
  }
  if (cover.kind === "role") return roleRefPath(cover.roleId, cover.refId);
  return "";
}
function GlobalSearchModal(props) {
  const open = !!props.open;
  const onClose = props.onClose;
  const dialogRef = useRef(null);
  const inputRef = useRef(null);
  const seqRef = useRef(0);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("all");
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState("");
  useDialogA11y(open, onClose, dialogRef);
  useEffect(function() {
    if (!open) return;
    setFilter("all");
    setError("");
    const timer = setTimeout(function() {
      if (inputRef.current && typeof inputRef.current.focus === "function") inputRef.current.focus();
    }, 30);
    return function() {
      clearTimeout(timer);
    };
  }, [open]);
  useEffect(function() {
    if (!open) return void 0;
    const q = String(query || "").trim();
    if (!q) {
      setResult(null);
      setLoading(false);
      setError("");
      return void 0;
    }
    const seq = ++seqRef.current;
    setLoading(true);
    setError("");
    const timer = setTimeout(function() {
      let url = "/search?q=" + encodeURIComponent(q) + "&limit=8";
      if (filter !== "all") url += "&type=" + encodeURIComponent(filter);
      if (props.sessionId) url += "&sessionId=" + encodeURIComponent(props.sessionId);
      if (props.projectId) url += "&projectId=" + encodeURIComponent(props.projectId);
      apiGet(url).then(function(r) {
        if (seq !== seqRef.current) return;
        setResult(r);
      }).catch(function(e) {
        if (seq !== seqRef.current) return;
        setResult(null);
        setError(String(e && e.message || e));
      }).finally(function() {
        if (seq === seqRef.current) setLoading(false);
      });
    }, 220);
    return function() {
      clearTimeout(timer);
    };
  }, [open, query, filter, props.sessionId, props.projectId]);
  if (!open) return null;
  const groups = result && result.groups || {};
  const totals = result && result.totals || {};
  const totalCount = Object.keys(totals).reduce(function(n, k) {
    return n + (Number(totals[k]) || 0);
  }, 0);
  const showGroups = filter === "all" ? GROUPS : GROUPS.filter(function(g) {
    return g[0] === filter;
  });
  async function runAction(item, fn) {
    if (!fn || busyId) return;
    setBusyId(item.id);
    try {
      await fn(item);
      if (typeof onClose === "function") onClose();
    } catch (e) {
      if (typeof props.toast === "function") props.toast("\u64CD\u4F5C\u5931\u8D25\uFF1A" + String(e && e.message || e), "error");
    } finally {
      setBusyId("");
    }
  }
  function actionsOf(item) {
    const buttons = [];
    if (item.type === "history") {
      const record = item.payload && item.payload.record;
      if (!record) return buttons;
      if (props.onReuseParams) buttons.push(h("button", {
        key: "reuse",
        type: "button",
        className: "iwb-btn tiny primary",
        disabled: !!busyId,
        onClick: function() {
          runAction(item, function() {
            return props.onReuseParams(record);
          });
        }
      }, "\u590D\u7528\u53C2\u6570"));
      if (props.onUseHistoryRef) buttons.push(h("button", {
        key: "ref",
        type: "button",
        className: "iwb-btn tiny",
        disabled: !!busyId,
        onClick: function() {
          runAction(item, function() {
            return props.onUseHistoryRef(record);
          });
        }
      }, "\u5E26\u5165\u69FD\u4F4D"));
      const roleRefs = Array.isArray(record.refs) ? record.refs.filter(function(r) {
        return r && r.roleId;
      }) : [];
      if (props.onSetBaseline && roleRefs.length) buttons.push(h("button", {
        key: "base",
        type: "button",
        className: "iwb-btn tiny",
        disabled: !!busyId,
        onClick: function() {
          runAction(item, function() {
            return props.onSetBaseline(record);
          });
        }
      }, "\u8BBE\u4E3A\u57FA\u51C6"));
    } else if (item.type === "asset") {
      const entry = item.payload && item.payload.entry;
      if (entry && props.onPickEntry) buttons.push(h("button", {
        key: "use",
        type: "button",
        className: "iwb-btn tiny primary",
        disabled: !!busyId,
        onClick: function() {
          runAction(item, function() {
            return props.onPickEntry(entry);
          });
        }
      }, "\u5E26\u5165\u69FD\u4F4D"));
    } else if (item.type === "role") {
      const role = item.payload && item.payload.role;
      if (role && props.onUseRole) buttons.push(h("button", {
        key: "use",
        type: "button",
        className: "iwb-btn tiny primary",
        disabled: !!busyId,
        onClick: function() {
          runAction(item, function() {
            return props.onUseRole(role);
          });
        }
      }, "\u9009\u7528\u89D2\u8272"));
    } else if (item.type === "roleVersion") {
      const p = item.payload || {};
      if (props.onAdoptVersion) buttons.push(h("button", {
        key: "base",
        type: "button",
        className: "iwb-btn tiny primary",
        disabled: !!busyId,
        onClick: function() {
          runAction(item, function() {
            return props.onAdoptVersion(p.roleId, p.version);
          });
        }
      }, busyId === item.id ? "\u8BBE\u7F6E\u4E2D\u2026" : "\u8BBE\u4E3A\u57FA\u51C6"));
    } else if (item.type === "shot") {
      const p = item.payload || {};
      if (props.onApplyShot && p.project && p.shot) buttons.push(h("button", {
        key: "apply",
        type: "button",
        className: "iwb-btn tiny primary",
        disabled: !!busyId,
        onClick: function() {
          runAction(item, function() {
            return props.onApplyShot(p.project, p.shot);
          });
        }
      }, "\u5E94\u7528\u955C\u5934"));
    }
    return buttons;
  }
  function renderItem(item) {
    const path = itemCoverPath(item);
    const actions = actionsOf(item);
    return h("div", { key: item.type + ":" + item.id, className: "iwb-search-result" }, [
      h("div", { key: "cover", className: "iwb-search-result-cover" }, path ? h(Img, { path, alt: item.title || "", className: "iwb-search-result-img" }) : h(Icon, { name: item.type === "role" || item.type === "roleVersion" ? "user" : item.type === "shot" ? "tasks" : "image", size: 18 })),
      h("div", { key: "main", className: "iwb-search-result-main" }, [
        h("div", { key: "title", className: "iwb-search-result-title", title: item.title || "" }, item.title || "\u672A\u547D\u540D"),
        item.subtitle ? h("div", { key: "sub", className: "iwb-search-result-sub", title: item.subtitle }, item.subtitle) : null,
        item.tags && item.tags.length ? h("div", { key: "tags", className: "iwb-search-result-tags" }, item.tags.map(function(t, i) {
          return h("span", { key: i, className: "iwb-search-result-tag" }, t);
        })) : null
      ]),
      actions.length ? h("div", { key: "actions", className: "iwb-search-result-actions" }, actions) : null
    ]);
  }
  return h("div", {
    className: "iwb-modal-overlay",
    onMouseDown: function(e) {
      if (e.target === e.currentTarget) onClose();
    }
  }, h("div", {
    className: "iwb-modal iwb-search-modal",
    ref: dialogRef,
    tabIndex: -1,
    role: "dialog",
    "aria-modal": true,
    "aria-labelledby": "iwb-search-title"
  }, [
    h("div", { key: "head", className: "iwb-modal-head" }, [
      h("div", { key: "t" }, [
        h("div", { key: "a", id: "iwb-search-title", className: "iwb-modal-title" }, "\u5168\u5C40\u641C\u7D22"),
        h("div", { key: "b", className: "iwb-modal-sub" }, "\u81EA\u7136\u8BED\u8A00\u67E5\u627E\u5386\u53F2\u3001\u7D20\u6750\u3001\u89D2\u8272\u7248\u672C\u4E0E\u5206\u955C\u955C\u5934\uFF0C\u53EF\u76F4\u63A5\u590D\u7528")
      ]),
      h("button", { key: "x", type: "button", className: "iwb-icon-btn", "aria-label": "\u5173\u95ED\u5168\u5C40\u641C\u7D22", onClick: onClose, title: "\u5173\u95ED" }, h(Icon, { name: "x", size: 18 }))
    ]),
    h("div", { key: "body", className: "iwb-modal-body iwb-search-body" }, [
      h("div", { key: "input", className: "iwb-search-input-wrap" }, [
        h(Icon, { key: "i", name: "search", size: 16 }),
        h("input", {
          key: "in",
          ref: inputRef,
          type: "text",
          className: "iwb-input iwb-search-global-input",
          value: query,
          placeholder: "\u8BD5\u8BD5\uFF1A\u4E0A\u6B21\u90A3\u5F20\u84DD\u8272\u548C\u670D\u96E8\u666F / \u8FD8\u6CA1\u7528\u8FC7\u7684\u670D\u88C5\u7D20\u6750",
          "aria-label": "\u81EA\u7136\u8BED\u8A00\u641C\u7D22",
          autoComplete: "off",
          onChange: function(e) {
            setQuery(e.target.value);
          },
          onKeyDown: function(e) {
            if (e.key === "Escape" && query) {
              e.stopPropagation();
              setQuery("");
            }
          }
        }),
        query ? h("button", { key: "clear", type: "button", className: "iwb-icon-btn tiny", "aria-label": "\u6E05\u7A7A\u641C\u7D22", onClick: function() {
          setQuery("");
        } }, h(Icon, { name: "x", size: 12 })) : null
      ]),
      h("div", { key: "filters", className: "iwb-search-filters" }, FILTERS.map(function(f) {
        return h("button", {
          key: f[0],
          type: "button",
          className: cx("iwb-chip iwb-search-filter", filter === f[0] && "active"),
          "aria-pressed": filter === f[0],
          onClick: function() {
            setFilter(f[0]);
          }
        }, f[1]);
      })),
      !query ? h("div", { key: "empty", className: "iwb-search-empty" }, [
        h(Icon, { key: "i", name: "search", size: 22 }),
        h("div", { key: "t" }, "\u7528\u81EA\u7136\u8BED\u8A00\u63CF\u8FF0\u4F60\u60F3\u627E\u7684\u5185\u5BB9"),
        h("div", { key: "s" }, "\u652F\u6301\u4E2D\u6587\u5173\u952E\u8BCD\u3001\u65F6\u95F4\uFF08\u4ECA\u5929 / \u4E0A\u5468 / \u6700\u8FD1 7 \u5929\uFF09\u3001\u753B\u98CE\u3001\u6A21\u5F0F\u3001\u6536\u85CF\u3001\u672A\u4F7F\u7528\u3001\u89D2\u8272\u7248\u672C\u7A33\u5B9A\u6027\u7B49\u3002"),
        h("div", { key: "ex", className: "iwb-search-examples" }, EXAMPLES.map(function(ex) {
          return h("button", { key: ex, type: "button", className: "iwb-chip iwb-search-example", onClick: function() {
            setQuery(ex);
          } }, ex);
        }))
      ]) : null,
      loading ? h("div", { key: "loading", className: "iwb-search-loading" }, [h("span", { key: "s", className: "iwb-spinner" }), "\u641C\u7D22\u4E2D\u2026"]) : null,
      error ? h("div", { key: "err", className: "iwb-validation" }, "\u641C\u7D22\u5931\u8D25\uFF1A" + error) : null,
      result && !loading && totalCount === 0 ? h("div", { key: "none", className: "iwb-search-empty" }, [
        h(Icon, { key: "i", name: "search", size: 20 }),
        h("div", { key: "t" }, "\u6CA1\u6709\u627E\u5230\u5339\u914D\u5185\u5BB9"),
        h("div", { key: "s" }, "\u8BD5\u8BD5\u66F4\u77ED\u7684\u5173\u952E\u8BCD\uFF0C\u6216\u5207\u6362\u4E0A\u65B9\u8303\u56F4\u3002")
      ]) : null,
      result ? h("div", { key: "groups", className: "iwb-search-groups" }, showGroups.map(function(g) {
        const list = groups[g[0]] || [];
        if (!list.length) return null;
        return h("section", { key: g[0], className: "iwb-search-group" }, [
          h("div", { key: "h", className: "iwb-search-group-head" }, [
            h("span", { key: "t", className: "iwb-search-group-title" }, g[1]),
            h("span", { key: "c", className: "iwb-search-group-count" }, String(list.length))
          ]),
          h("div", { key: "list", className: "iwb-search-group-list" }, list.map(renderItem))
        ]);
      })) : null
    ]),
    h("div", { key: "foot", className: "iwb-modal-foot" }, [
      h("div", { key: "hint", className: "iwb-foot-note" }, result && result.parsed && result.parsed.tokens && result.parsed.tokens.length ? "\u5339\u914D\u8BCD\uFF1A" + result.parsed.tokens.slice(0, 8).join(" \xB7 ") : "Ctrl / Cmd + K \u5FEB\u901F\u6253\u5F00"),
      h("div", { key: "actions", className: "iwb-row" }, [
        h("button", { key: "close", type: "button", className: "iwb-btn", onClick: onClose }, "\u5173\u95ED")
      ])
    ])
  ]));
}

// src/client/modals/ImageReviewModal.js
function ImageReviewModal(props) {
  const state = props.state || {};
  const record = state.record;
  const busy = !!state.busy;
  const result = state.result;
  const error = state.error || "";
  const dialogRef = useRef(null);
  useDialogA11y(!!record, function() {
    if (!busy && props.onClose) props.onClose();
  }, dialogRef);
  if (!record) return null;
  const path = record.files && record.files[0] ? historyImagePath(record.id, 0) : "";
  const scores = result && result.scores || {};
  const scoreRows = [
    ["\u753B\u9762\u7B26\u5408", scores.promptAdherence],
    ["\u6784\u56FE", scores.composition],
    ["\u5149\u7EBF", scores.lighting],
    ["\u7ED3\u6784 / \u4EBA\u4F53", scores.anatomy],
    ["\u753B\u9762\u7455\u75B5", scores.artifacts],
    ["\u89D2\u8272\u4E00\u81F4", scores.characterConsistency],
    ["\u98CE\u683C\u5339\u914D", scores.styleMatch]
  ];
  const scoreClass = function(n) {
    return n >= 85 ? "good" : n >= 70 ? "warn" : "bad";
  };
  return h("div", {
    className: "iwb-modal-overlay",
    onMouseDown: function(e) {
      if (e.target === e.currentTarget && !busy && props.onClose) props.onClose();
    }
  }, h("div", { className: "iwb-modal iwb-review-modal", ref: dialogRef, tabIndex: -1, role: "dialog", "aria-modal": true, "aria-labelledby": "iwb-review-title" }, [
    h("div", { key: "head", className: "iwb-modal-head" }, [
      h("div", { key: "t" }, [
        h("div", { key: "a", id: "iwb-review-title", className: "iwb-modal-title" }, "AI \u8BC4\u56FE"),
        h("div", { key: "b", className: "iwb-modal-sub" }, "\u7528 DSH \u5F53\u524D\u89C6\u89C9\u6A21\u578B\u68C0\u67E5\u753B\u9762\u3001\u63D0\u793A\u8BCD\u7B26\u5408\u5EA6\u4E0E\u89D2\u8272\u4E00\u81F4\u6027")
      ]),
      h("button", { key: "x", type: "button", className: "iwb-icon-btn", "aria-label": "\u5173\u95ED AI \u8BC4\u56FE", disabled: busy, onClick: props.onClose, title: "\u5173\u95ED" }, h(Icon, { name: "x", size: 18 }))
    ]),
    h("div", { key: "body", className: "iwb-modal-body iwb-review-body" }, [
      h("div", { key: "left", className: "iwb-review-media" }, [
        path ? h(Img, { key: "im", path, alt: record.prompt || "\u751F\u6210\u7ED3\u679C" }) : h("div", { key: "no", className: "iwb-empty" }, "\u6CA1\u6709\u53EF\u8BC4\u56FE\u7684\u56FE\u7247"),
        h("div", { key: "p", className: "iwb-review-prompt" }, record.prompt || "\uFF08\u65E0\u63D0\u793A\u8BCD\uFF09"),
        h("div", { key: "m", className: "iwb-foot-hint" }, [record.model, record.aspect, record.resolution].filter(Boolean).join(" \xB7 "))
      ]),
      h("div", { key: "right", className: "iwb-review-result" }, [
        busy ? h("div", { key: "busy", className: "iwb-review-state" }, [h("span", { key: "s", className: "iwb-spinner" }), h("span", { key: "t" }, "\u6B63\u5728\u770B\u56FE\u8BC4\u5BA1\uFF0C\u8BF7\u7A0D\u5019\u2026")]) : error ? h("div", { key: "err", className: "iwb-review-state bad" }, [
          h("div", { key: "m", className: "iwb-validation" }, error),
          h("div", { key: "acts", className: "iwb-row" }, [
            h("button", { key: "retry", type: "button", className: "iwb-btn tiny primary", onClick: function() {
              if (props.onRun) props.onRun();
            } }, "\u91CD\u8BD5"),
            h("button", { key: "x", type: "button", className: "iwb-btn tiny", onClick: props.onClose }, "\u5173\u95ED")
          ])
        ]) : result ? h(React.Fragment, { key: "res" }, [
          h("div", { key: "overall", className: cx("iwb-review-overall", scoreClass(result.overall)) }, [
            h("span", { key: "n", className: "iwb-review-score" }, String(result.overall ?? "-")),
            h("span", { key: "u", className: "iwb-review-score-unit" }, "/ 100 \u7EFC\u5408"),
            result.model ? h("span", { key: "m", className: "iwb-foot-hint" }, result.model) : null
          ]),
          h("div", { key: "scores", className: "iwb-review-scores" }, scoreRows.map(function(row) {
            const n = Number(row[1]);
            const has = Number.isFinite(n);
            return h("div", { key: row[0], className: "iwb-review-score-row" }, [
              h("span", { key: "l", className: "iwb-review-score-label" }, row[0]),
              h("span", { key: "b", className: "iwb-review-bar" }, h("span", { className: cx("iwb-review-bar-fill", has && scoreClass(n)), style: { width: (has ? Math.max(0, Math.min(100, n)) : 0) + "%" } })),
              h("span", { key: "n", className: "iwb-review-score-num" }, has ? String(n) : "-")
            ]);
          })),
          result.issues && result.issues.length ? h("div", { key: "issues", className: "iwb-review-block" }, [
            h("div", { key: "t", className: "iwb-review-block-title" }, "\u53D1\u73B0\u7684\u95EE\u9898"),
            h("ul", { key: "list" }, result.issues.map(function(x, i) {
              return h("li", { key: i }, x);
            }))
          ]) : null,
          result.suggestions && result.suggestions.length ? h("div", { key: "sugs", className: "iwb-review-block" }, [
            h("div", { key: "t", className: "iwb-review-block-title" }, "\u4FEE\u6539\u5EFA\u8BAE"),
            h("ul", { key: "list" }, result.suggestions.map(function(x, i) {
              return h("li", { key: i }, x);
            }))
          ]) : null,
          result.suggestedPrompt ? h("div", { key: "sp", className: "iwb-review-block" }, [
            h("div", { key: "t", className: "iwb-review-block-title" }, "\u5EFA\u8BAE\u63D0\u793A\u8BCD"),
            h("pre", { key: "p", className: "iwb-role-preview-text" }, result.suggestedPrompt)
          ]) : null,
          result.notes ? h("div", { key: "notes", className: "iwb-review-notes" }, result.notes) : null,
          h("div", { key: "acts", className: "iwb-review-actions" }, [
            result.suggestedPrompt && props.onApplyPrompt ? h("button", {
              key: "apply",
              type: "button",
              className: "iwb-btn",
              title: "\u628A\u5EFA\u8BAE\u63D0\u793A\u8BCD\u586B\u5165\u5DE5\u4F5C\u53F0\u63D0\u793A\u8BCD\uFF08\u4E0D\u4F1A\u7ACB\u5373\u751F\u6210\uFF09",
              onClick: function() {
                props.onApplyPrompt(result.suggestedPrompt);
              }
            }, "\u91C7\u7528\u5EFA\u8BAE\u63D0\u793A\u8BCD") : null,
            result.suggestedPrompt && props.onRetrySuggestion ? h("button", {
              key: "retry-suggestion",
              type: "button",
              className: "iwb-btn primary",
              title: "\u4F7F\u7528\u5EFA\u8BAE\u63D0\u793A\u8BCD\u91CD\u65B0\u751F\u6210 1 \u5F20\u56FE\u7247\uFF08\u4F1A\u5148\u5F39\u51FA\u786E\u8BA4\uFF09",
              onClick: function() {
                props.onRetrySuggestion(result.suggestedPrompt);
              }
            }, "\u6309\u5EFA\u8BAE\u91CD\u8DD1") : null,
            h("button", { key: "again", type: "button", className: "iwb-btn", disabled: busy, onClick: function() {
              if (props.onRun) props.onRun();
            } }, "\u91CD\u65B0\u8BC4\u56FE")
          ])
        ]) : h("div", { key: "idle", className: "iwb-review-state" }, [
          h("div", { key: "t" }, "\u8FD8\u6CA1\u6709\u8BC4\u56FE\u7ED3\u679C"),
          h("button", { key: "run", type: "button", className: "iwb-btn primary", onClick: function() {
            if (props.onRun) props.onRun();
          } }, "\u5F00\u59CB AI \u8BC4\u56FE")
        ])
      ])
    ])
  ]));
}

// src/client/shared/project-model.js
function projectDraftOf(project) {
  const p = project || {};
  return {
    name: p.name || "",
    brief: p.brief || "",
    styleKeywords: p.styleKeywords || "",
    palette: p.palette || "",
    lighting: p.lighting || "",
    camera: p.camera || "",
    composition: p.composition || "",
    avoid: p.avoid || "",
    notes: p.notes || ""
  };
}
function emptyProjectDraft() {
  return { name: "", brief: "", styleKeywords: "", palette: "", lighting: "", camera: "", composition: "", avoid: "", notes: "" };
}
function projectPayloadOf(draft) {
  const d = draft || {};
  const out = {};
  ["name", "brief", "styleKeywords", "palette", "lighting", "camera", "composition", "avoid", "notes"].forEach(function(k) {
    if (typeof d[k] === "string") out[k] = d[k];
  });
  return out;
}

// src/client/modals/ProjectManagerModal.js
function ProjectManagerModal(props) {
  const open = !!props.open;
  const projects = Array.isArray(props.projects) ? props.projects : [];
  const activeId = props.activeId || "";
  const dialogRef = useRef(null);
  const [selectedId, setSelectedId] = useState("");
  const [draft, setDraft] = useState(null);
  const [newMode, setNewMode] = useState(false);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [deleteArmed, setDeleteArmed] = useState(false);
  const [shotDraft, setShotDraft] = useState({ title: "", description: "", prompt: "", mode: "free", aspect: "", resolution: "", style: "", requirement: "" });
  useDialogA11y(open, function() {
    if (!busy) props.onClose && props.onClose();
  }, dialogRef);
  useEffect(function() {
    if (!open) return;
    setError("");
    setDeleteArmed(false);
    setNewMode(false);
    const target = projects.find(function(p) {
      return p.id === activeId;
    }) || projects[0] || null;
    if (target) {
      setSelectedId(target.id);
      setDraft(projectDraftOf(target));
    } else {
      setSelectedId("");
      setDraft(emptyProjectDraft());
      setNewMode(true);
    }
  }, [open]);
  if (!open) return null;
  const current = projects.find(function(p) {
    return p.id === selectedId;
  }) || null;
  const d = draft || emptyProjectDraft();
  const update = function(key, value) {
    setDraft(function(prev) {
      return Object.assign({}, prev || emptyProjectDraft(), { [key]: value });
    });
  };
  const refresh = function(nextItems, focusProject) {
    if (props.onChanged) props.onChanged(nextItems || [], focusProject || null);
  };
  async function saveProject() {
    if (busy) return;
    if (!String(d.name || "").trim()) {
      setError("\u9879\u76EE\u540D\u79F0\u4E0D\u80FD\u4E3A\u7A7A");
      return;
    }
    setBusy("save");
    setError("");
    try {
      const body = projectPayloadOf(d);
      const r = selectedId && !newMode ? await apiPut("/projects/" + encodeURIComponent(selectedId), body) : await apiPost("/projects", body);
      const saved = r && r.project;
      if (saved) {
        setSelectedId(saved.id);
        setNewMode(false);
        setDraft(projectDraftOf(saved));
        refresh(r.items || [], null);
        if (props.toast) props.toast("\u5DF2\u4FDD\u5B58\u9879\u76EE\u300C" + saved.name + "\u300D", "success");
      }
    } catch (e) {
      setError("\u4FDD\u5B58\u5931\u8D25\uFF1A" + String(e.message || e));
    } finally {
      setBusy("");
    }
  }
  async function activateProject(project) {
    if (!project || !props.onSelect) return;
    props.onSelect(project.id);
    if (props.toast) props.toast("\u5DF2\u5207\u6362\u5230\u9879\u76EE\u300C" + project.name + "\u300D", "success");
  }
  async function deleteCurrent() {
    if (!current || busy) return;
    if (!deleteArmed) {
      setDeleteArmed(true);
      return;
    }
    setDeleteArmed(false);
    setBusy("delete");
    setError("");
    try {
      const r = await apiDelete("/projects/" + encodeURIComponent(current.id));
      if (props.onDelete) props.onDelete(current.id);
      refresh(r.items || [], null);
      const next = (r.items || [])[0] || null;
      if (next) {
        setSelectedId(next.id);
        setDraft(projectDraftOf(next));
        setNewMode(false);
      } else {
        setSelectedId("");
        setDraft(emptyProjectDraft());
        setNewMode(true);
      }
      if (props.toast) props.toast("\u5DF2\u5220\u9664\u9879\u76EE\u300C" + current.name + "\u300D", "info");
    } catch (e) {
      setError("\u5220\u9664\u5931\u8D25\uFF1A" + String(e.message || e));
    } finally {
      setBusy("");
    }
  }
  async function addShot() {
    if (!current || busy) return;
    if (!String(shotDraft.title || shotDraft.prompt || shotDraft.description || "").trim()) {
      setError("\u955C\u5934\u81F3\u5C11\u9700\u8981\u6807\u9898\u3001\u63CF\u8FF0\u6216\u63D0\u793A\u8BCD");
      return;
    }
    setBusy("shot");
    setError("");
    try {
      const r = await apiPost("/projects/" + encodeURIComponent(current.id) + "/shots", { shots: [shotDraft] });
      if (r && r.project) {
        setDraft(projectDraftOf(r.project));
        refresh(props.projects, r.project);
        setShotDraft({ title: "", description: "", prompt: "", mode: "free", aspect: "", resolution: "", style: "", requirement: "" });
        if (props.toast) props.toast("\u5DF2\u6DFB\u52A0\u955C\u5934", "success");
      }
    } catch (e) {
      setError("\u6DFB\u52A0\u955C\u5934\u5931\u8D25\uFF1A" + String(e.message || e));
    } finally {
      setBusy("");
    }
  }
  async function removeShot(shot) {
    if (!current || !shot || busy) return;
    setBusy("shot:" + shot.id);
    setError("");
    try {
      const r = await apiDelete("/projects/" + encodeURIComponent(current.id) + "/shots/" + encodeURIComponent(shot.id));
      if (r && r.project) {
        setDraft(projectDraftOf(r.project));
        refresh(props.projects, r.project);
      }
    } catch (e) {
      setError("\u5220\u9664\u955C\u5934\u5931\u8D25\uFF1A" + String(e.message || e));
    } finally {
      setBusy("");
    }
  }
  const modeLabel = function(id) {
    const m = FALLBACK_MODES[id];
    return m ? m.label : id || "free";
  };
  const field = function(key, label, opts) {
    const o = opts || {};
    return h("label", { key, className: "iwb-project-field" }, [
      h("span", { key: "l", className: "iwb-field-label" }, label),
      o.multiline ? h("textarea", { className: "iwb-textarea", rows: o.rows || 2, value: d[key] || "", placeholder: o.placeholder || "", onChange: function(e) {
        update(key, e.target.value);
      } }) : h("input", { type: "text", className: "iwb-input", value: d[key] || "", placeholder: o.placeholder || "", onChange: function(e) {
        update(key, e.target.value);
      } })
    ]);
  };
  return h("div", {
    className: "iwb-modal-overlay",
    onMouseDown: function(e) {
      if (e.target === e.currentTarget && !busy && props.onClose) props.onClose();
    }
  }, h("div", { className: "iwb-modal iwb-project-modal", ref: dialogRef, tabIndex: -1, role: "dialog", "aria-modal": true, "aria-labelledby": "iwb-project-title" }, [
    h("div", { key: "head", className: "iwb-modal-head" }, [
      h("div", { key: "t" }, [
        h("div", { key: "a", id: "iwb-project-title", className: "iwb-modal-title" }, "\u521B\u4F5C\u9879\u76EE\u4E0E Style Bible"),
        h("div", { key: "b", className: "iwb-modal-sub" }, "\u9879\u76EE\u98CE\u683C\u4F1A\u81EA\u52A8\u52A0\u5165\u63D0\u793A\u8BCD\uFF0C\u5E76\u4F9B AI \u52A9\u624B\u4E0E DSH Agent \u8BFB\u53D6\uFF1B\u5206\u955C\u955C\u5934\u53EF\u5728\u6B64\u7BA1\u7406")
      ]),
      h("button", { key: "x", type: "button", className: "iwb-icon-btn", "aria-label": "\u5173\u95ED\u9879\u76EE", disabled: !!busy, onClick: props.onClose, title: "\u5173\u95ED" }, h(Icon, { name: "x", size: 18 }))
    ]),
    h("div", { key: "body", className: "iwb-modal-body iwb-project-body" }, [
      h("div", { key: "left", className: "iwb-project-list" }, [
        h("div", { key: "head", className: "iwb-row iwb-project-list-head" }, [
          h("span", { key: "t", className: "iwb-field-label" }, "\u9879\u76EE"),
          h("button", {
            key: "new",
            type: "button",
            className: "iwb-btn tiny",
            onClick: function() {
              setNewMode(true);
              setSelectedId("");
              setDraft(emptyProjectDraft());
              setDeleteArmed(false);
              setError("");
            }
          }, "\uFF0B \u65B0\u5EFA")
        ]),
        projects.length === 0 ? h("div", { key: "empty", className: "iwb-foot-hint" }, "\u8FD8\u6CA1\u6709\u9879\u76EE\uFF0C\u65B0\u5EFA\u4E00\u4E2A\u4FDD\u5B58\u98CE\u683C\u5723\u7ECF\u3002") : null,
        projects.map(function(p) {
          return h("button", {
            key: p.id,
            type: "button",
            className: cx("iwb-project-item", p.id === selectedId && !newMode && "active"),
            onClick: function() {
              setNewMode(false);
              setSelectedId(p.id);
              setDraft(projectDraftOf(p));
              setDeleteArmed(false);
              setError("");
            }
          }, [
            h("span", { key: "n", className: "iwb-project-item-name" }, p.name || "\u672A\u547D\u540D\u9879\u76EE"),
            h("span", { key: "m", className: "iwb-project-item-meta" }, (p.shots ? p.shots.length + " \u955C\u5934" : "0 \u955C\u5934") + (p.id === activeId ? " \xB7 \u5F53\u524D" : ""))
          ]);
        })
      ]),
      h("div", { key: "right", className: "iwb-project-editor" }, [
        error ? h("div", { key: "err", className: "iwb-validation" }, error) : null,
        h("div", { key: "core", className: "iwb-project-grid" }, [
          field("name", "\u9879\u76EE\u540D\u79F0", { placeholder: "\u4F8B\u5982\uFF1A\u96E8\u591C\u4FA6\u63A2\u5206\u955C" }),
          field("brief", "\u9879\u76EE\u76EE\u6807 / \u7B80\u4ECB", { multiline: true, rows: 2, placeholder: "\u8FD9\u7EC4\u56FE\u8981\u8868\u8FBE\u4EC0\u4E48\u3001\u4F7F\u7528\u573A\u666F\u3001\u4EA4\u4ED8\u76EE\u6807" }),
          field("styleKeywords", "\u98CE\u683C\u5173\u952E\u8BCD", { placeholder: "\u4F8B\u5982\uFF1A\u7535\u5F71\u611F\u3001\u6697\u8C03\u3001\u96E8\u591C\u9713\u8679\u3001\u80F6\u7247\u9897\u7C92" }),
          field("palette", "\u914D\u8272", { placeholder: "\u4F8B\u5982\uFF1A\u9752\u84DD + \u6696\u6A59\u70B9\u7F00" }),
          field("lighting", "\u5149\u7EBF", { placeholder: "\u4F8B\u5982\uFF1A\u4F4E\u8C03\u4FA7\u9006\u5149\u3001\u6E7F\u6DA6\u5730\u9762\u53CD\u5149" }),
          field("camera", "\u955C\u5934", { placeholder: "\u4F8B\u5982\uFF1A35mm\u3001\u6D45\u666F\u6DF1\u3001\u4F4E\u673A\u4F4D" }),
          field("composition", "\u6784\u56FE", { placeholder: "\u4F8B\u5982\uFF1A\u7559\u767D\u3001\u4E2D\u5FC3\u5BF9\u79F0\u3001\u7535\u5F71\u5BBD\u94F6\u5E55" }),
          field("avoid", "\u907F\u514D\u9879", { placeholder: "\u4F8B\u5982\uFF1A\u4E0D\u8981\u6587\u5B57\u3001\u4E0D\u8981\u5361\u901A\u6E32\u67D3\u3001\u4E0D\u8981\u8FC7\u66DD" }),
          field("notes", "\u5907\u6CE8 / \u9A8C\u6536\u504F\u597D", { multiline: true, rows: 2, placeholder: "\u89D2\u8272\u3001\u9053\u5177\u3001\u573A\u666F\u8FDE\u7EED\u6027\u7B49\u957F\u671F\u8981\u6C42" })
        ]),
        h("div", { key: "actions", className: "iwb-project-actions" }, [
          h("button", { key: "save", type: "button", className: "iwb-btn primary", disabled: !!busy, onClick: saveProject }, busy === "save" ? "\u4FDD\u5B58\u4E2D\u2026" : newMode ? "\u521B\u5EFA\u9879\u76EE" : "\u4FDD\u5B58\u9879\u76EE"),
          current && !newMode ? h("button", {
            key: "act",
            type: "button",
            className: cx("iwb-btn", current.id === activeId && "active"),
            disabled: current.id === activeId || !!busy,
            onClick: function() {
              activateProject(current);
            }
          }, current.id === activeId ? "\u5F53\u524D\u9879\u76EE" : "\u8BBE\u4E3A\u5F53\u524D\u9879\u76EE") : null,
          current && !newMode ? h("button", {
            key: "del",
            type: "button",
            className: cx("iwb-btn danger", deleteArmed && "confirm"),
            disabled: !!busy,
            onClick: deleteCurrent
          }, deleteArmed ? "\u786E\u8BA4\u5220\u9664\u9879\u76EE" : "\u5220\u9664") : null
        ]),
        current && !newMode ? h("div", { key: "shots", className: "iwb-project-shots" }, [
          h("div", { key: "head", className: "iwb-row iwb-project-shots-head" }, [
            h("span", { key: "t", className: "iwb-field-label" }, "\u5206\u955C / \u955C\u5934\u6E05\u5355\uFF08" + (current.shots ? current.shots.length : 0) + "\uFF09"),
            h("span", { key: "h", className: "iwb-foot-hint" }, "\u70B9\u300C\u5E94\u7528\u300D\u628A\u955C\u5934\u8F7D\u5165\u5DE5\u4F5C\u53F0\uFF1B\u4E5F\u53EF\u8BA9 DSH Agent \u7528 storyboard_manage \u7BA1\u7406")
          ]),
          (current.shots || []).length ? h("div", { key: "list", className: "iwb-project-shot-list" }, current.shots.map(function(shot, i) {
            return h("div", { key: shot.id, className: "iwb-project-shot" }, [
              h("div", { key: "main", className: "iwb-project-shot-main" }, [
                h("div", { key: "t", className: "iwb-project-shot-title" }, i + 1 + ". " + (shot.title || "\u672A\u547D\u540D\u955C\u5934")),
                h("div", { key: "p", className: "iwb-project-shot-prompt" }, shot.prompt || shot.description || "\uFF08\u65E0\u63D0\u793A\u8BCD\uFF09"),
                h("div", { key: "m", className: "iwb-project-item-meta" }, [modeLabel(shot.mode || "free"), shot.style || "", shot.aspect || "", shot.status || "planned", shot.historyId ? "\u7ED3\u679C " + String(shot.historyId).slice(-8) : ""].filter(Boolean).join(" \xB7 "))
              ]),
              h("div", { key: "acts", className: "iwb-project-shot-actions" }, [
                h("button", {
                  key: "apply",
                  type: "button",
                  className: "iwb-btn tiny primary",
                  onClick: function() {
                    if (props.onApplyShot) {
                      props.onApplyShot(current, shot);
                      if (props.onClose) props.onClose();
                    }
                  }
                }, "\u5E94\u7528"),
                h("button", {
                  key: "del",
                  type: "button",
                  className: "iwb-btn tiny danger",
                  disabled: !!busy,
                  onClick: function() {
                    removeShot(shot);
                  }
                }, busy === "shot:" + shot.id ? "\u2026" : "\xD7")
              ])
            ]);
          })) : h("div", { key: "empty", className: "iwb-foot-hint" }, "\u8FD8\u6CA1\u6709\u955C\u5934\u3002\u6DFB\u52A0\u4E00\u4E2A\uFF0C\u6216\u8BA9 DSH Agent \u6309 iwb-storyboard \u6280\u80FD\u751F\u6210\u5206\u955C\u6E05\u5355\u3002"),
          h("div", { key: "add", className: "iwb-project-shot-add" }, [
            h("input", { key: "title", type: "text", className: "iwb-input", placeholder: "\u955C\u5934\u6807\u9898\uFF0C\u4F8B\u5982\uFF1A\u96E8\u591C\u8857\u89D2\u76F8\u9047", value: shotDraft.title, onChange: function(e) {
              setShotDraft(function(p) {
                return Object.assign({}, p, { title: e.target.value });
              });
            } }),
            h("textarea", { key: "prompt", className: "iwb-textarea", rows: 2, placeholder: "\u955C\u5934\u63D0\u793A\u8BCD / \u753B\u9762\u63CF\u8FF0", value: shotDraft.prompt, onChange: function(e) {
              setShotDraft(function(p) {
                return Object.assign({}, p, { prompt: e.target.value });
              });
            } }),
            h("div", { key: "row", className: "iwb-project-shot-row" }, [
              h("select", { key: "mode", className: "iwb-input", value: shotDraft.mode, onChange: function(e) {
                setShotDraft(function(p) {
                  return Object.assign({}, p, { mode: e.target.value });
                });
              } }, MODE_ORDER.map(function(m) {
                return h("option", { key: m, value: m }, FALLBACK_MODES[m] && FALLBACK_MODES[m].label || m);
              })),
              h("select", { key: "aspect", className: "iwb-input", value: shotDraft.aspect, onChange: function(e) {
                setShotDraft(function(p) {
                  return Object.assign({}, p, { aspect: e.target.value });
                });
              } }, [h("option", { key: "", value: "" }, "\u9ED8\u8BA4\u753B\u5E45")].concat(ASPECTS.map(function(a) {
                return h("option", { key: a, value: a }, a);
              }))),
              h("select", { key: "style", className: "iwb-input", value: shotDraft.style, onChange: function(e) {
                setShotDraft(function(p) {
                  return Object.assign({}, p, { style: e.target.value });
                });
              } }, styleOptionNodes(STYLE_PRESETS, STYLE_GROUP_LABELS))
            ]),
            h("button", { key: "add", type: "button", className: "iwb-btn tiny", disabled: !!busy, onClick: addShot }, busy === "shot" ? "\u6DFB\u52A0\u4E2D\u2026" : "\uFF0B \u6DFB\u52A0\u955C\u5934")
          ])
        ]) : null
      ])
    ])
  ]));
}

// src/client/modals/PromptDetailModal.js
function PromptDetailModal(props) {
  const record = props.record;
  const dialogRef = useRef(null);
  useDialogA11y(!!record, props.onClose, dialogRef);
  if (!record) return null;
  const refs = Array.isArray(record.refs) ? record.refs : [];
  const chips = [];
  if (record.model) chips.push(record.model);
  if (record.aspect) chips.push("\u753B\u5E45 " + record.aspect);
  if (record.resolution) chips.push("\u5206\u8FA8\u7387 " + record.resolution);
  chips.push(formatTime(record.updatedAt || record.createdAt));
  const fullPrompt = record.fullPrompt || "";
  const apiPrompt = record.apiPrompt || "";
  return h("div", {
    className: "iwb-modal-overlay",
    onMouseDown: function(e) {
      if (e.target === e.currentTarget) props.onClose();
    }
  }, h("div", {
    className: "iwb-modal iwb-confirm-modal",
    ref: dialogRef,
    tabIndex: -1,
    role: "dialog",
    "aria-modal": true,
    "aria-labelledby": "iwb-prompt-detail-title"
  }, [
    h("div", { key: "head", className: "iwb-modal-head" }, [
      h("div", { key: "t" }, [
        h("div", { key: "a", id: "iwb-prompt-detail-title", className: "iwb-modal-title" }, "\u672C\u6B21\u6267\u884C\u63D0\u793A\u8BCD"),
        h("div", { key: "b", className: "iwb-modal-sub" }, record.prompt || "\u751F\u6210\u8BB0\u5F55")
      ]),
      h("button", { key: "x", type: "button", className: "iwb-icon-btn", "aria-label": "\u5173\u95ED\u63D0\u793A\u8BCD", onClick: props.onClose, title: "\u5173\u95ED" }, h(Icon, { name: "x", size: 18 }))
    ]),
    h("div", { key: "body", className: "iwb-modal-body iwb-confirm-body" }, [
      chips.length ? h("div", { key: "meta", className: "iwb-confirm-chips" }, chips.map(function(c, i) {
        return h("span", { key: i, className: "iwb-confirm-chip" }, c);
      })) : null,
      h("div", { key: "prompts", className: "iwb-confirm-prompts" }, h(PromptExecutionList, {
        prompt: record.prompt || "",
        requirement: record.requirement || "",
        fullPrompt,
        apiPrompt,
        compacted: !!fullPrompt && !!apiPrompt && fullPrompt !== apiPrompt
      })),
      h(PromptRefsList, { key: "refs", refs }),
      record.error ? h("div", { key: "err", className: "iwb-validation" }, record.error) : null
    ]),
    h("div", { key: "foot", className: "iwb-modal-foot" }, [
      h("div", { key: "hint", className: "iwb-foot-note" }, "\u5B9E\u9645\u53D1\u9001\u5185\u5BB9\u4EE5\u672C\u6B21\u6267\u884C\u7684\u63D0\u793A\u8BCD\u4E3A\u51C6"),
      h("div", { key: "actions", className: "iwb-row" }, [
        h("button", { key: "close", type: "button", className: "iwb-btn primary", onClick: props.onClose }, "\u5173\u95ED")
      ])
    ])
  ]));
}

// src/client/modals/ReferenceAnalyzeModal.js
function ReferenceAnalyzeModal(props) {
  const state = props.state || {};
  const ref = state.ref;
  const busy = !!state.busy;
  const result = state.result;
  const error = state.error || "";
  const saving = !!state.saving;
  const dialogRef = useRef(null);
  useDialogA11y(!!ref, function() {
    if (!busy && !saving && props.onClose) props.onClose();
  }, dialogRef);
  if (!ref) return null;
  const analysis = result || null;
  const modeLabel = function(id) {
    const m = FALLBACK_MODES[id];
    return m ? m.label : id;
  };
  const styleLabel = function(id) {
    const s = STYLE_PRESETS.find(function(x) {
      return x.value === id;
    });
    return s ? s.label : id;
  };
  const slotLabelText = function(id) {
    return id === "base" ? "\u539F\u56FE" : SLOT_DEFS[id] && SLOT_DEFS[id].label || id;
  };
  return h("div", {
    className: "iwb-modal-overlay",
    onMouseDown: function(e) {
      if (e.target === e.currentTarget && !busy && !saving && props.onClose) props.onClose();
    }
  }, h("div", { className: "iwb-modal iwb-refanalyze-modal", ref: dialogRef, tabIndex: -1, role: "dialog", "aria-modal": true, "aria-labelledby": "iwb-refanalyze-title" }, [
    h("div", { key: "head", className: "iwb-modal-head" }, [
      h("div", { key: "t" }, [
        h("div", { key: "a", id: "iwb-refanalyze-title", className: "iwb-modal-title" }, "AI \u7406\u89E3\u53C2\u8003\u56FE"),
        h("div", { key: "b", className: "iwb-modal-sub" }, ref.name || ref.label || "\u53C2\u8003\u56FE")
      ]),
      h("button", { key: "x", type: "button", className: "iwb-icon-btn", "aria-label": "\u5173\u95ED\u53C2\u8003\u56FE\u7406\u89E3", disabled: busy || saving, onClick: props.onClose, title: "\u5173\u95ED" }, h(Icon, { name: "x", size: 18 }))
    ]),
    h("div", { key: "body", className: "iwb-modal-body iwb-refanalyze-body" }, [
      h("div", { key: "media", className: "iwb-refanalyze-media" }, ref.path ? h(Img, { path: ref.path, alt: ref.name || ref.label || "" }) : h("div", { className: "iwb-empty" }, "\u6CA1\u6709\u9884\u89C8\u56FE")),
      h("div", { key: "content", className: "iwb-refanalyze-content" }, [
        busy ? h("div", { key: "busy", className: "iwb-review-state" }, [h("span", { key: "s", className: "iwb-spinner" }), h("span", { key: "t" }, "\u6B63\u5728\u5206\u6790\u753B\u9762\u3001\u98CE\u683C\u4E0E\u53EF\u590D\u7528\u4FE1\u606F\u2026")]) : error ? h("div", { key: "err", className: "iwb-review-state bad" }, [
          h("div", { key: "m", className: "iwb-validation" }, error),
          h("div", { key: "acts", className: "iwb-row" }, [
            h("button", { key: "retry", type: "button", className: "iwb-btn tiny primary", onClick: function() {
              if (props.onRetry) props.onRetry();
            } }, "\u91CD\u8BD5"),
            h("button", { key: "x", type: "button", className: "iwb-btn tiny", onClick: props.onClose }, "\u5173\u95ED")
          ])
        ]) : analysis ? h(React.Fragment, { key: "res" }, [
          h("div", { key: "sum", className: "iwb-refanalyze-summary" }, [
            analysis.cached ? h("span", { key: "cache", className: "iwb-pill ok", title: "\u540C\u4E00\u56FE\u7247\u4E0E\u4E0A\u4E0B\u6587\u4F1A\u590D\u7528\u4E0A\u6B21\u5206\u6790\u7ED3\u679C\uFF1B\u70B9\u201C\u91CD\u65B0\u5206\u6790\u201D\u53EF\u5F3A\u5236\u5237\u65B0" }, "\u7F13\u5B58\u7ED3\u679C") : null,
            " ",
            analysis.summary || "\uFF08\u65E0\u6458\u8981\uFF09"
          ]),
          analysis.tags && analysis.tags.length ? h("div", { key: "tags", className: "iwb-row iwb-refanalyze-tags" }, analysis.tags.map(function(t) {
            return h("span", { key: t, className: "iwb-chip" }, t);
          })) : null,
          h("div", { key: "grid", className: "iwb-refanalyze-grid" }, [
            ["\u4E3B\u4F53", analysis.subject],
            ["\u6784\u56FE", analysis.composition],
            ["\u955C\u5934", analysis.camera],
            ["\u5149\u7EBF", analysis.lighting],
            ["\u8272\u5F69", analysis.color],
            ["\u98CE\u683C", analysis.style],
            ["\u670D\u88C5", analysis.clothing],
            ["\u59FF\u6001", analysis.pose],
            ["\u80CC\u666F", analysis.background]
          ].filter(function(x) {
            return x[1];
          }).map(function(x) {
            return h("div", { key: x[0], className: "iwb-refanalyze-item" }, [
              h("span", { key: "l", className: "iwb-review-score-label" }, x[0]),
              h("span", { key: "v" }, x[1])
            ]);
          })),
          analysis.suggestedPrompt ? h("div", { key: "sp", className: "iwb-review-block" }, [
            h("div", { key: "t", className: "iwb-review-block-title" }, "\u5EFA\u8BAE\u63D0\u793A\u8BCD"),
            h("pre", { key: "p", className: "iwb-role-preview-text" }, analysis.suggestedPrompt)
          ]) : null,
          h("div", { key: "meta", className: "iwb-refanalyze-meta" }, [
            h("span", { key: "mode", className: "iwb-pill" }, "\u5EFA\u8BAE\u6A21\u5F0F\uFF1A" + modeLabel(analysis.suggestedMode)),
            analysis.suggestedStyle ? h("span", { key: "style", className: "iwb-pill" }, "\u5EFA\u8BAE\u753B\u98CE\uFF1A" + styleLabel(analysis.suggestedStyle)) : null,
            h("span", { key: "slot", className: "iwb-pill" }, "\u5EFA\u8BAE\u69FD\u4F4D\uFF1A" + slotLabelText(analysis.suggestedSlot))
          ]),
          h("div", { key: "acts", className: "iwb-review-actions" }, [
            analysis.suggestedPrompt && props.onApplyPrompt ? h("button", {
              key: "prompt",
              type: "button",
              className: "iwb-btn primary",
              onClick: function() {
                props.onApplyPrompt(analysis);
              }
            }, "\u586B\u5165\u63D0\u793A\u8BCD") : null,
            props.onApplySettings ? h("button", {
              key: "settings",
              type: "button",
              className: "iwb-btn",
              onClick: function() {
                props.onApplySettings(analysis);
              }
            }, "\u5E94\u7528\u6A21\u5F0F / \u753B\u98CE") : null,
            analysis.saveAs && props.onSaveAsset ? h("button", {
              key: "save",
              type: "button",
              className: "iwb-btn",
              disabled: saving,
              onClick: function() {
                props.onSaveAsset(analysis.saveAs);
              }
            }, saving ? "\u4FDD\u5B58\u4E2D\u2026" : "\u4FDD\u5B58\u4E3A" + (CAT_LABELS[analysis.saveAs.category] || "\u7D20\u6750")) : null,
            props.onUpdateEntry ? h("button", {
              key: "update-entry",
              type: "button",
              className: "iwb-btn",
              disabled: saving,
              title: "\u628A\u91CD\u65B0\u63D0\u53D6\u7684\u540D\u79F0\u3001\u5206\u7C7B\u3001\u6807\u7B7E\u4E0E\u63CF\u8FF0\u5199\u56DE\u5F53\u524D\u7D20\u6750",
              onClick: function() {
                props.onUpdateEntry(analysis);
              }
            }, saving ? "\u66F4\u65B0\u4E2D\u2026" : props.entryActionLabel || "\u66F4\u65B0\u7D20\u6750\u4FE1\u606F") : null,
            h("button", { key: "again", type: "button", className: "iwb-btn", disabled: busy || saving, onClick: function() {
              if (props.onRetry) props.onRetry();
            } }, "\u91CD\u65B0\u5206\u6790")
          ])
        ]) : h("div", { key: "idle", className: "iwb-review-state" }, [
          h("div", { key: "t" }, "\u8FD8\u6CA1\u6709\u5206\u6790\u7ED3\u679C"),
          h("button", { key: "run", type: "button", className: "iwb-btn primary", onClick: function() {
            if (props.onRetry) props.onRetry();
          } }, "\u5F00\u59CB\u5206\u6790")
        ])
      ])
    ])
  ]));
}

// src/client/roles/role-model.js
var ROLE_KIND_LABELS = { portrait: "\u5934\u50CF", fullBody: "\u5168\u8EAB\u56FE", threeView: "\u8F6C\u9762\u677F", expression: "\u8868\u60C5", turnaround: "\u8F6C\u9762\u677F" };
function roleKindLabel(kind) {
  return ROLE_KIND_LABELS[kind] || "\u53C2\u8003\u56FE";
}
var BASELINE_SOURCE_LABELS = { manual: "\u624B\u52A8\u8BBE\u7F6E", history: "\u751F\u6210\u7ED3\u679C\u91C7\u7EB3", consistency: "\u4E00\u81F4\u6027\u6D4B\u8BD5\u91C7\u7EB3", generate: "\u89D2\u8272\u751F\u6210", initial: "\u521D\u59CB\u4E3B\u53C2\u8003" };
function roleBaselineSourceLabel(source) {
  return BASELINE_SOURCE_LABELS[source] || (source ? String(source) : "");
}
var ROLE_STATUSES = ["\u8349\u7A3F", "\u53EF\u7528", "\u5DF2\u9501\u5B9A", "\u5F52\u6863"];
var CONSISTENCY_PROBLEM_TAGS = ["\u8138\u578B\u6F02\u79FB", "\u4E94\u5B98\u53D8\u5316", "\u53D1\u578B\u53D8\u5316", "\u670D\u88C5\u53D8\u5316", "\u4F53\u578B\u53D8\u5316", "\u914D\u9970\u53D8\u5316", "\u573A\u666F\u4E32\u6270", "\u5176\u4ED6"];
var ROLE_LOCK_FIELDS = [
  ["face", "\u8138\u578B / \u4E94\u5B98", "\u4F8B\u5982\uFF1A\u9E45\u86CB\u8138\uFF0C\u773C\u5C3E\u5FAE\u6311\uFF0C\u9F3B\u6881\u633A\u76F4"],
  ["hair", "\u53D1\u578B / \u53D1\u8272", "\u4F8B\u5982\uFF1A\u94F6\u767D\u8272\u9F50\u80A9\u76F4\u53D1\uFF0C\u8584\u5218\u6D77"],
  ["eyes", "\u773C\u775B", "\u4F8B\u5982\uFF1A\u7EA2\u77B3\uFF0C\u773C\u578B\u504F\u957F"],
  ["body", "\u4F53\u578B", "\u4F8B\u5982\uFF1A\u8EAB\u5F62\u7EA4\u7EC6\uFF0C\u80A9\u7EBF\u5E73\u76F4"],
  ["signature", "\u6807\u5FD7\u7279\u5F81", "\u4F8B\u5982\uFF1A\u5DE6\u8033\u94F6\u8272\u8033\u5760\uFF0C\u9501\u9AA8\u5C0F\u75E3"],
  ["outfit", "\u670D\u88C5", "\u9ED8\u8BA4\u670D\u9970\u6216\u56FE\u6807\u670D\u88C5"]
];
var ROLE_LOCK_LABELS = ROLE_LOCK_FIELDS.reduce(function(acc, x) {
  acc[x[0]] = x[1];
  return acc;
}, {});
var ROLE_DEFAULT_LOCKS = ROLE_LOCK_FIELDS.map(function(x) {
  return x[0];
});
function normalizeLocksClient(value) {
  if (!Array.isArray(value)) return ROLE_DEFAULT_LOCKS.slice();
  return ROLE_DEFAULT_LOCKS.filter(function(key) {
    return value.indexOf(key) >= 0;
  });
}
function emptyRoleDraft() {
  return {
    name: "",
    aliases: "",
    tags: "",
    status: "\u8349\u7A3F",
    appearance: "",
    face: "",
    hair: "",
    eyes: "",
    body: "",
    signature: "",
    defaultOutfit: "",
    defaultOutfitId: "",
    persona: "",
    locks: ROLE_DEFAULT_LOCKS.slice(),
    // 旧版字段只用于保留 / 清理已有数据，不在新界面编辑。
    fixed: "",
    negative: "",
    hairVariants: "",
    situational: ""
  };
}
function roleToDraft(role) {
  const d = emptyRoleDraft();
  if (!role) return d;
  Object.keys(d).forEach(function(k) {
    if (k !== "locks" && typeof role[k] === "string") d[k] = role[k];
  });
  if (role.status) d.status = role.status;
  d.locks = normalizeLocksClient(role.locks);
  return d;
}
function rolePrimaryRefOf(role) {
  if (!role) return null;
  if (role.primaryRef) return role.primaryRef;
  if (!Array.isArray(role.refs) || !role.refs.length) return null;
  return role.refs.find(function(r) {
    return r.primary;
  }) || role.refs[0];
}
function roleRefTypeOfClient(ref) {
  const text = [ref && ref.refRole, ref && ref.label].filter(Boolean).join(" ");
  if (/表情|九宫格/.test(text)) return "expression";
  if (/三视图|转面板|设定图/.test(text)) return "sheet";
  if (/全身|体型|身材/.test(text)) return "fullBody";
  if (/服装|服饰|衣/.test(text)) return "outfit";
  if (/头像|脸部|五官|封面|脸/.test(text)) return "portrait";
  if (/姿势|动作/.test(text)) return "pose";
  return "other";
}
function roleRefIsSheetClient(ref) {
  const kind = roleRefTypeOfClient(ref);
  return kind === "sheet" || kind === "expression";
}
function roleRefUseHintClient(ref) {
  switch (roleRefTypeOfClient(ref)) {
    case "portrait":
      return { label: "\u89D2\u8272\u5934\u50CF\uFF08\u9501\u5B9A\u8138\u578B\u4E94\u5B98\u4E0E\u53D1\u578B\uFF09", description: "\u4E25\u683C\u4FDD\u6301\u8138\u578B\u3001\u4E94\u5B98\u3001\u53D1\u578B\u53D1\u8272\u4E0E\u6C14\u8D28\u4E00\u81F4" };
    case "fullBody":
      return { label: "\u89D2\u8272\u5168\u8EAB\uFF08\u9501\u5B9A\u4F53\u578B\u4E0E\u670D\u88C5\uFF09", description: "\u4E25\u683C\u4FDD\u6301\u4F53\u578B\u6BD4\u4F8B\u3001\u670D\u88C5\u6B3E\u5F0F\u3001\u989C\u8272\u3001\u6750\u8D28\u4E0E\u914D\u9970\u4E00\u81F4" };
    case "outfit":
      return { label: "\u89D2\u8272\u670D\u88C5\uFF08\u9501\u5B9A\u670D\u88C5\uFF09", description: "\u4E25\u683C\u4FDD\u6301\u670D\u88C5\u6B3E\u5F0F\u3001\u989C\u8272\u3001\u6750\u8D28\u4E0E\u914D\u9970\u4E00\u81F4" };
    case "sheet":
      return { label: "\u89D2\u8272\u8F6C\u9762\u677F\uFF08\u591A\u89D2\u5EA6\u7ED3\u6784\u53C2\u8003\uFF09", description: "\u53C2\u8003\u591A\u89D2\u5EA6\u7ED3\u6784\u3001\u53D1\u578B\u4E0E\u670D\u88C5\u8BBE\u5B9A\uFF0C\u4EC5\u7528\u4E8E\u591A\u89C6\u56FE\u4EFB\u52A1\uFF0C\u4E0D\u8981\u590D\u523B\u62FC\u56FE\u6392\u7248" };
    case "expression":
      return { label: "\u89D2\u8272\u8868\u60C5\u8BBE\u5B9A\uFF08\u8868\u60C5\u53C2\u8003\uFF09", description: "\u4EC5\u53C2\u8003\u8868\u60C5\u53D8\u5316\u4E0E\u4E94\u5B98\u7279\u5F81\uFF0C\u4E0D\u8981\u590D\u523B\u4E5D\u5BAB\u683C\u6392\u7248" };
    case "pose":
      return { label: "\u89D2\u8272\u59FF\u52BF\u53C2\u8003", description: "\u53C2\u8003\u89D2\u8272\u52A8\u4F5C\u4E0E\u4F53\u6001\uFF0C\u4FDD\u6301\u4EBA\u7269\u7279\u5F81\u4E00\u81F4" };
    default:
      return { label: "\u89D2\u8272\u53C2\u8003", description: "\u4E25\u683C\u4FDD\u6301\u89D2\u8272\u8138\u578B\u3001\u53D1\u578B\u3001\u4F53\u578B\u4E0E\u670D\u88C5\u7279\u5F81\u4E00\u81F4" };
  }
}
function roleRefKindLabelClient(ref) {
  switch (roleRefTypeOfClient(ref)) {
    case "portrait":
      return "\u8138\u90E8/\u53D1\u578B";
    case "fullBody":
      return "\u4F53\u578B/\u670D\u88C5";
    case "outfit":
      return "\u670D\u88C5";
    case "sheet":
      return "\u8BBE\u5B9A\u56FE";
    case "expression":
      return "\u8868\u60C5\u8BBE\u5B9A";
    case "pose":
      return "\u59FF\u52BF";
    default:
      return "\u53C2\u8003";
  }
}
function roleRefRankClient(ref) {
  switch (roleRefTypeOfClient(ref)) {
    case "portrait":
      return 4;
    case "fullBody":
      return 3;
    case "outfit":
      return 2;
    case "pose":
      return 1;
    default:
      return 0;
  }
}
function sortedRoleRefsClient(role) {
  const list = role && Array.isArray(role.refs) ? role.refs.slice() : [];
  if (!list.length && role && role.primaryRef && role.primaryRef.id) list.push(Object.assign({ primary: true }, role.primaryRef));
  return list.sort(function(a, b) {
    return Number(b.primary) - Number(a.primary) || roleRefRankClient(b) - roleRefRankClient(a);
  });
}
function smartRoleRefsClient(role, modeId) {
  const all = sortedRoleRefsClient(role);
  if (!all.length) return [];
  const clean = all.filter(function(ref) {
    return !roleRefIsSheetClient(ref);
  });
  if (!clean.length) return [all[0]];
  const primary = clean.find(function(ref) {
    return ref.primary;
  }) || clean[0];
  const limit = modeId === "edit" || modeId === "style" ? 1 : 2;
  const chosen = [primary];
  if (limit > 1) {
    const kind = roleRefTypeOfClient(primary);
    let complement = null;
    if (kind === "portrait") {
      complement = clean.find(function(ref) {
        return ref !== primary && roleRefTypeOfClient(ref) === "fullBody";
      });
    } else if (kind === "fullBody") {
      complement = clean.find(function(ref) {
        return ref !== primary && roleRefTypeOfClient(ref) === "portrait";
      });
    }
    if (!complement) complement = clean.find(function(ref) {
      return ref !== primary;
    });
    if (complement) chosen.push(complement);
  }
  return chosen.slice(0, limit);
}
function roleRefToSlotItem(role, ref, slot) {
  const hint = roleRefUseHintClient(ref);
  return {
    uid: "role:" + role.id + ":" + ref.id,
    type: "role",
    roleId: role.id,
    refId: ref.id,
    name: role.name,
    roleName: role.name,
    label: ref.label || ref.refRole || role.name,
    refRole: ref.refRole || "",
    primary: ref.primary === true,
    roleMain: false,
    description: hint.description,
    path: roleRefPath(role.id, ref.id),
    role: slot
  };
}
var ROLE_PLANS_STORAGE_PREFIX = "dsh-iwb:role-plans:v1";
function rolePlansStorageKey(sessionId) {
  const sid = String(sessionId || "");
  return ROLE_PLANS_STORAGE_PREFIX + ":" + (sid ? encodeURIComponent(sid) : "default");
}
function sanitizeRolePlans(raw) {
  const out = {};
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return out;
  Object.keys(raw).slice(0, 20).forEach(function(modeId) {
    const list = Array.isArray(raw[modeId]) ? raw[modeId] : [];
    const plan = list.slice(0, 8).map(function(entry) {
      if (!entry || typeof entry.roleId !== "string" || !entry.roleId) return null;
      const refIds = Array.isArray(entry.refIds) ? entry.refIds.filter(function(id) {
        return typeof id === "string" && id;
      }).slice(0, 30) : [];
      if (!refIds.length) return null;
      return {
        roleId: entry.roleId,
        slot: typeof entry.slot === "string" && entry.slot ? entry.slot : "character",
        refIds,
        main: entry.main === true
      };
    }).filter(Boolean);
    if (plan.length) out[modeId] = plan;
  });
  return out;
}
function readStoredRolePlans(sessionId) {
  try {
    const raw = localStorage.getItem(rolePlansStorageKey(sessionId));
    return raw ? sanitizeRolePlans(JSON.parse(raw)) : {};
  } catch (e) {
    return {};
  }
}
function writeStoredRolePlans(sessionId, plans) {
  try {
    const key = rolePlansStorageKey(sessionId);
    if (!plans || !Object.keys(plans).length) localStorage.removeItem(key);
    else localStorage.setItem(key, JSON.stringify(plans));
  } catch (e) {
  }
}
function slotsHaveRoleRefs(slots) {
  return SLOT_ORDER.some(function(s) {
    return (slots[s] || []).some(function(x) {
      return x && x.type === "role";
    });
  });
}
function captureRolePlanFromSlots(slots) {
  const order = [];
  const map = {};
  SLOT_ORDER.forEach(function(slot) {
    (slots[slot] || []).forEach(function(item) {
      if (!item || item.type !== "role" || !item.roleId || !item.refId) return;
      if (!map[item.roleId]) {
        map[item.roleId] = { roleId: item.roleId, slot: item.role || slot, refIds: [], main: false };
        order.push(item.roleId);
      }
      const entry = map[item.roleId];
      if (entry.refIds.indexOf(item.refId) < 0) entry.refIds.push(item.refId);
      if (item.roleMain === true) entry.main = true;
    });
  });
  if (order.length) map[order[0]].main = true;
  return order.map(function(id) {
    return map[id];
  });
}
function normalizeRoleMainInSlots(slots) {
  const order = [];
  SLOT_ORDER.forEach(function(s) {
    (slots[s] || []).forEach(function(x) {
      if (x && x.type === "role" && x.roleId && order.indexOf(x.roleId) < 0) order.push(x.roleId);
    });
  });
  const mainId = order[0] || "";
  const next = Object.assign({}, slots);
  SLOT_ORDER.forEach(function(s) {
    const list = slots[s] || [];
    next[s] = list.map(function(x) {
      return x && x.type === "role" ? Object.assign({}, x, { roleMain: x.roleId === mainId }) : x;
    });
  });
  return next;
}
function insertRoleItemsInSlots(prevSlots, roleId, slot, items) {
  const next = Object.assign({}, prevSlots);
  SLOT_ORDER.forEach(function(s) {
    next[s] = (prevSlots[s] || []).filter(function(x) {
      return !(x && x.type === "role" && x.roleId === roleId);
    });
  });
  const oldList = prevSlots[slot] || [];
  const firstOldIdx = oldList.findIndex(function(x) {
    return x && x.type === "role" && x.roleId === roleId;
  });
  const base = next[slot] || [];
  let insertAt;
  if (firstOldIdx >= 0) {
    insertAt = oldList.slice(0, firstOldIdx).filter(function(x) {
      return !(x && x.type === "role" && x.roleId === roleId);
    }).length;
  } else {
    insertAt = 0;
    while (insertAt < base.length && base[insertAt] && base[insertAt].type === "role") insertAt++;
  }
  next[slot] = base.slice(0, insertAt).concat(items, base.slice(insertAt));
  return next;
}
function appendRoleItemToSlots(prevSlots, roleId, slot, item) {
  const next = Object.assign({}, prevSlots);
  const list = prevSlots[slot] || [];
  let lastIdx = -1;
  list.forEach(function(x, i) {
    if (x && x.type === "role" && x.roleId === roleId) lastIdx = i;
  });
  let insertAt;
  if (lastIdx >= 0) insertAt = lastIdx + 1;
  else {
    insertAt = 0;
    while (insertAt < list.length && list[insertAt] && list[insertAt].type === "role") insertAt++;
  }
  next[slot] = list.slice(0, insertAt).concat([item], list.slice(insertAt));
  return next;
}
function removeRoleItemsFromSlots(prevSlots, roleId, refId) {
  const next = Object.assign({}, prevSlots);
  SLOT_ORDER.forEach(function(s) {
    next[s] = (prevSlots[s] || []).filter(function(x) {
      if (!x || x.type !== "role" || x.roleId !== roleId) return true;
      return refId ? x.refId !== refId : false;
    });
  });
  return next;
}
function promoteRoleInSlots(prevSlots, roleId, preferredSlot) {
  const targetItems = [];
  SLOT_ORDER.forEach(function(s) {
    (prevSlots[s] || []).forEach(function(x) {
      if (x && x.type === "role" && x.roleId === roleId) targetItems.push(x);
    });
  });
  if (!targetItems.length) return prevSlots;
  let mainSlot = SLOT_ORDER.indexOf(preferredSlot) >= 0 ? preferredSlot : "";
  if (!mainSlot) {
    for (let i = 0; i < SLOT_ORDER.length; i++) {
      const s = SLOT_ORDER[i];
      if ((prevSlots[s] || []).some(function(x) {
        return x && x.type === "role";
      })) {
        mainSlot = s;
        break;
      }
    }
  }
  if (!mainSlot) return prevSlots;
  const next = Object.assign({}, prevSlots);
  SLOT_ORDER.forEach(function(s) {
    next[s] = (prevSlots[s] || []).filter(function(x) {
      return !(x && x.type === "role" && x.roleId === roleId);
    });
  });
  next[mainSlot] = targetItems.concat(next[mainSlot] || []);
  return normalizeRoleMainInSlots(next);
}
function buildSmartRolePlanFromSlots(prevSlots, roles, modeId) {
  const current = captureRolePlanFromSlots(prevSlots);
  if (!current.length) return [];
  return current.map(function(entry) {
    const role = (roles || []).find(function(r) {
      return r && r.id === entry.roleId;
    });
    if (!role) return null;
    const picks = smartRoleRefsClient(role, modeId);
    if (!picks.length) return null;
    return {
      roleId: role.id,
      slot: entry.slot,
      refIds: picks.map(function(ref) {
        return ref.id;
      }),
      main: entry.main
    };
  }).filter(Boolean);
}
function applyRolePlanToSlots(prevSlots, plan, roles, modeDef, maxRefs) {
  const next = Object.assign({}, prevSlots);
  SLOT_ORDER.forEach(function(s) {
    next[s] = (prevSlots[s] || []).filter(function(x) {
      return !(x && x.type === "role");
    });
  });
  const slotList = modeDef && modeDef.slots || [];
  const nonRoleTotal = SLOT_ORDER.reduce(function(n, s) {
    return n + (next[s] || []).length;
  }, 0);
  let available = Math.max(0, maxRefs - nonRoleTotal);
  const itemsBySlot = {};
  (plan || []).forEach(function(entry) {
    if (available <= 0 || !entry || !entry.roleId) return;
    const role = (roles || []).find(function(r) {
      return r && r.id === entry.roleId;
    });
    if (!role) return;
    let slot = entry.slot || "character";
    if (slotList.indexOf(slot) < 0) slot = slotList.indexOf("character") >= 0 ? "character" : slotList[0] || "extra";
    const allRefs = sortedRoleRefsClient(role);
    const byId = {};
    allRefs.forEach(function(ref) {
      byId[ref.id] = ref;
    });
    (entry.refIds || []).forEach(function(refId) {
      if (available <= 0) return;
      const ref = byId[refId];
      if (!ref) return;
      const item = roleRefToSlotItem(role, ref, slot);
      item.roleMain = entry.main === true;
      if (!itemsBySlot[slot]) itemsBySlot[slot] = [];
      itemsBySlot[slot].push(item);
      available--;
    });
  });
  Object.keys(itemsBySlot).forEach(function(slot) {
    next[slot] = itemsBySlot[slot].concat(next[slot] || []);
  });
  return normalizeRoleMainInSlots(next);
}
function roleSummaryOf(role) {
  if (!role) return null;
  const primary = rolePrimaryRefOf(role);
  const refs = Array.isArray(role.refs) ? role.refs : [];
  return {
    id: role.id,
    name: role.name || "\u672A\u547D\u540D\u89D2\u8272",
    status: role.status || "\u8349\u7A3F",
    favorite: role.favorite === true,
    tags: role.tags || "",
    aliases: role.aliases || "",
    appearance: role.appearance || "",
    face: role.face || "",
    hair: role.hair || "",
    eyes: role.eyes || "",
    signature: role.signature || "",
    defaultOutfit: role.defaultOutfit || "",
    updatedAt: role.updatedAt || "",
    refsCount: role.refsCount !== void 0 ? role.refsCount : refs.length,
    baseline: role.baseline || null,
    refs: refs.map(function(ref) {
      return {
        id: ref.id || "",
        label: ref.label || "",
        refRole: ref.refRole || "",
        primary: ref.primary === true
      };
    }),
    primaryRef: primary ? {
      id: primary.id,
      label: primary.label,
      refRole: primary.refRole,
      file: primary.file,
      primary: true
    } : null,
    description: role.description || [role.name, role.appearance, role.face].filter(Boolean).join("\uFF1B").slice(0, 600)
  };
}

// src/client/shared/gallery.js
var GAL = {
  sources: [
    "https://ai-pose-gallery.smallyoung.cn/",
    "https://ai-pose-gallery.anhao.app/",
    "https://cdn.jsdelivr.net/gh/anhao/ai-pose-gallery-zh@main/",
    "https://fastly.jsdelivr.net/gh/anhao/ai-pose-gallery-zh@main/",
    "https://raw.githubusercontent.com/anhao/ai-pose-gallery-zh/main/"
  ],
  bases: [
    "https://ai-pose-gallery.smallyoung.cn/",
    "https://ai-pose-gallery.anhao.app/",
    "https://cdn.jsdelivr.net/gh/anhao/ai-pose-gallery-zh@main/",
    "https://fastly.jsdelivr.net/gh/anhao/ai-pose-gallery-zh@main/",
    "https://raw.githubusercontent.com/anhao/ai-pose-gallery-zh/main/"
  ],
  manifest: "data/manifest.json",
  files: {
    face: "data/portrait-zh.json",
    costume: [
      "data/costume-zh.json",
      "data/costume-shisei-zh.json",
      "data/costume-anime-zh.json",
      "data/costume-gia-anime-zh.json"
    ],
    pose: "data/pose-zh.json"
  },
  sourceLabels: {
    gia: "\u73B0\u5B9E\u7A7F\u642D",
    shisei: "\u4E2D\u56FD\u5386\u4EE3",
    charadb: "\u4E8C\u6B21\u5143\xB7CharaDB",
    "gia-anime": "\u4E8C\u6B21\u5143\xB7\u30AE\u30A2"
  },
  mapping: { pose: {}, costume: {}, face: {} },
  nsfwRe: /性感|缠绵|内衣|睡衣|泳装|魅力写真|双人互动|贴身穿搭|魅力穿搭/,
  cacheHours: 24,
  manifestLoaded: false,
  hashes: {},
  items: {},
  promises: {}
};
var GAL_LIBS = [["face", "\u4EBA\u50CF"], ["costume", "\u670D\u88C5"], ["pose", "\u59FF\u52BF"]];
var IMG_RE = /\.(png|jpe?g|webp|gif|avif)(\?.*)?$/i;
var isAbsUrl = (s) => /^https?:/i.test(s);
var GAL_CACHE_PREFIX = "dsh-iwb:gal:v1:";
function galCacheGet(key) {
  try {
    const raw = localStorage.getItem(GAL_CACHE_PREFIX + key);
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    return null;
  }
}
function galCacheSet(key, value) {
  try {
    localStorage.setItem(GAL_CACHE_PREFIX + key, JSON.stringify(value));
  } catch (e) {
  }
}
function galCacheDel(key) {
  try {
    localStorage.removeItem(GAL_CACHE_PREFIX + key);
  } catch (e) {
  }
}
function galSignal(ms) {
  try {
    return AbortSignal.timeout(ms);
  } catch (e) {
    const c = new AbortController();
    setTimeout(function() {
      c.abort();
    }, ms);
    return c.signal;
  }
}
async function galFetchText(url) {
  const res = await fetch(url, { credentials: "omit", cache: "no-store", signal: galSignal(15e3) });
  if (!res.ok) throw new Error("HTTP " + res.status);
  return res.text();
}
function galMime(p) {
  return { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif", avif: "image/avif" }[(String(p).split("?")[0].split(".").pop() || "").toLowerCase()] || "image/jpeg";
}
function galToArray(j) {
  if (Array.isArray(j)) return j;
  let best = [];
  const walk = function(o, d) {
    if (!o || typeof o !== "object" || d > 2) return;
    Object.keys(o).forEach(function(k) {
      const v = o[k];
      if (Array.isArray(v)) {
        if (v.length > best.length && v[0] && typeof v[0] === "object") best = v;
      } else walk(v, d + 1);
    });
  };
  walk(j, 0);
  return best;
}
function galApplyManifest(m, base) {
  if (!m || typeof m !== "object" || !m.libraries) return;
  GAL.bases = [base].concat(GAL.sources.filter(function(b) {
    return b !== base;
  }));
  if (m.sourceLabels && typeof m.sourceLabels === "object") Object.assign(GAL.sourceLabels, m.sourceLabels);
  if (m.mapping && typeof m.mapping === "object") {
    Object.keys(m.mapping).forEach(function(k) {
      if (m.mapping[k] && typeof m.mapping[k] === "object") Object.assign(GAL.mapping[k] = GAL.mapping[k] || {}, m.mapping[k]);
    });
  }
  if (m.nsfwPattern && typeof m.nsfwPattern === "string") {
    try {
      GAL.nsfwRe = new RegExp(m.nsfwPattern);
    } catch (e) {
    }
  }
  Object.keys(m.libraries).forEach(function(lib) {
    const def = m.libraries[lib];
    if (!def || typeof def !== "object") return;
    if (Array.isArray(def.files) && def.files.length) GAL.files[lib] = def.files;
    if (def.hash) GAL.hashes[lib] = String(def.hash);
  });
}
async function galEnsureManifest() {
  if (GAL.manifestLoaded) return;
  GAL.manifestLoaded = true;
  const cached = galCacheGet("manifest");
  if (cached && cached.m && cached.base && Date.now() - cached.t < GAL.cacheHours * 36e5) {
    galApplyManifest(cached.m, cached.base);
    return;
  }
  for (let i = 0; i < GAL.sources.length; i++) {
    const base = GAL.sources[i];
    try {
      const m = JSON.parse(await galFetchText(base + GAL.manifest));
      if (!m || typeof m !== "object" || !m.libraries) continue;
      galApplyManifest(m, base);
      galCacheSet("manifest", { t: Date.now(), m, base });
      return;
    } catch (e) {
    }
  }
}
async function galLoadRaw(lib) {
  await galEnsureManifest();
  const remoteHash = GAL.hashes[lib] || "";
  const cacheKey = "cache_v1_" + lib;
  const cached = galCacheGet(cacheKey);
  if (cached && cached.d && cached.d.length) {
    if (remoteHash ? cached.h === remoteHash : Date.now() - cached.t < GAL.cacheHours * 36e5) return cached.d;
  }
  const rawFiles = Array.isArray(GAL.files[lib]) ? GAL.files[lib] : [GAL.files[lib]];
  const fileDefs = rawFiles.map(function(f) {
    return typeof f === "string" ? { path: f } : f;
  }).filter(function(f) {
    return f && f.path;
  });
  let lastErr = null;
  for (let bi = 0; bi < GAL.bases.length; bi++) {
    const base = GAL.bases[bi];
    try {
      const results = await Promise.all(fileDefs.map(async function(f) {
        const list = galToArray(JSON.parse(await galFetchText(base + f.path)));
        if (f.cat2 || f.source) {
          list.forEach(function(item) {
            if (item && typeof item === "object") {
              if (f.cat2 && !item._cat2) item._cat2 = f.cat2;
              if (f.source && !item.source) item.source = f.source;
            }
          });
        }
        return list;
      }));
      const arr = results.flat();
      if (!arr.length) throw new Error("\u6570\u636E\u4E3A\u7A7A");
      GAL.bases = [base].concat(GAL.sources.filter(function(b) {
        return b !== base;
      }));
      galCacheSet(cacheKey, { t: Date.now(), h: remoteHash, d: arr });
      return arr;
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error("\u5728\u7EBF\u56FE\u5E93\u52A0\u8F7D\u5931\u8D25");
}
function galReader(lib) {
  const m = GAL.mapping[lib] || {};
  return function(r, name2, res) {
    if (m[name2] && r[m[name2]] != null) return String(r[m[name2]]);
    for (let i = 0; i < res.length; i++) {
      const keys = Object.keys(r);
      for (let j = 0; j < keys.length; j++) {
        const k = keys[j];
        const v = r[k];
        if (res[i].test(k) && v != null && v !== "" && typeof v !== "object") return String(v);
      }
    }
    return "";
  };
}
function galFixPath(v, kind, dir) {
  if (!v || isAbsUrl(v) || v.indexOf("/") >= 0) return v;
  return (kind === "thumb" ? "thumbs/" : "img/") + (dir ? dir + "/" : "") + v;
}
function galAllText(r) {
  return Object.keys(r).map(function(k) {
    return r[k];
  }).filter(function(v) {
    return typeof v === "string" || typeof v === "number";
  }).join(" ").toLowerCase();
}
function galNormPose(recs) {
  const rd = galReader("pose");
  const groups = /* @__PURE__ */ new Map();
  recs.forEach(function(r, i) {
    const sys = rd(r, "sys", [/体系|系統/]);
    const no = rd(r, "no", [/姿势编号|ポーズ番号/]);
    const key = sys + "|" + (no || r.id || i);
    let it = groups.get(key);
    if (!it) {
      const subCat = rd(r, "cat", [/^分类$|分類/]);
      it = {
        lib: "pose",
        id: key,
        title: rd(r, "title", [/姿势名称|ポーズ名/]) || no || key,
        cat: sys,
        cat2: subCat,
        angles: [],
        cur: 0,
        nsfw: Boolean(r["\u654F\u611F"]) || GAL.nsfwRe.test(sys + " " + subCat),
        s: ""
      };
      groups.set(key, it);
    }
    if (r["\u654F\u611F"]) it.nsfw = true;
    it.angles.push({
      angle: rd(r, "angle", [/角度|アングル/]),
      thumb: galFixPath(rd(r, "thumb", [/缩略|サムネ|thumb/i]), "thumb"),
      full: galFixPath(rd(r, "full", [/^原图$|原寸|full/i]), "full"),
      id: r.id || ""
    });
    it.s += " " + galAllText(r);
  });
  const out = Array.from(groups.values());
  out.forEach(function(it) {
    let f = -1;
    it.angles.forEach(function(a, i) {
      if (f < 0 && /正面/.test(a.angle)) f = i;
    });
    it.cur = f > -1 ? f : 0;
    it.search = it.s;
    it.thumb = it.angles[it.cur] ? it.angles[it.cur].thumb : "";
    it.full = it.angles[it.cur] ? it.angles[it.cur].full : "";
  });
  return out;
}
function galNormGeneric(lib, recs) {
  const rd = galReader(lib);
  const dir = lib === "face" ? "portrait" : "costume";
  return recs.map(function(r, i) {
    let thumb = rd(r, "thumb", [/缩略|サムネ|thumb/i]);
    let full = rd(r, "full", [/^原图$|原寸|原图|full|origin/i]);
    if (!thumb || !full) {
      const imgs = Object.keys(r).map(function(k) {
        return r[k];
      }).filter(function(v) {
        return typeof v === "string" && IMG_RE.test(v);
      });
      thumb = thumb || imgs.find(function(v) {
        return /thumb/i.test(v);
      }) || imgs[0] || "";
      full = full || imgs.find(function(v) {
        return v !== thumb;
      }) || imgs[0] || "";
    }
    const id = rd(r, "id", [/^id$/i, /图片ID|编号/i]) || lib + "-" + i;
    const isFace = lib === "face";
    const rawTags = r["\u6807\u7B7E"] !== void 0 ? r["\u6807\u7B7E"] : r.tags;
    const hair = isFace ? rd(r, "hair", [/细分发型|发型名称|发型/]) : "";
    const cat = isFace ? rd(r, "cat", [/发长/]) : r["\u5927\u7C7B"] || r._cat2 || r.source && GAL.sourceLabels[r.source] || r["\u6765\u6E90"] || (r["\u4E00\u7EA7\u5206\u7C7B"] === "\u4E8C\u6B21\u5143" || isAbsUrl(thumb) ? "\u4E8C\u6B21\u5143" : "\u73B0\u5B9E\u7A7F\u642D");
    const rawSubCat = isFace ? hair : rd(r, "cat2", [/^分类$/, /^类别$/, /^子分类$/, /穿搭|季节|分类/]);
    const cat2 = !isFace && (!rawSubCat || rawSubCat === cat) && Array.isArray(rawTags) && rawTags[0] ? String(rawTags[0]) : rawSubCat;
    const title = rd(r, "title", isFace ? [/^标题$|^名称$/, /细分发型|发型名称/, /发型/] : [/中文.*(名|描述)|名称|款式|单品|name|title/i]) || id;
    const desc = Array.isArray(rawTags) ? rawTags.filter(Boolean).join("\u3001") : rd(r, "desc", [/标签|tags/i]);
    const en = rd(r, "en", [/英文|prompt|english|关键词/i]);
    const hasViews = Array.isArray(r.views) && r.views.length > 0;
    const angles = hasViews ? r.views.map(function(v) {
      return {
        angle: v.label || v.id || "",
        thumb: galFixPath(v["\u7F29\u7565\u56FE"] || v.thumb || "", "thumb", dir),
        full: galFixPath(v["\u539F\u56FE"] || v["\u9884\u89C8\u56FE"] || v.full || "", "full", dir),
        id: id + "_" + (v.id || v.label || "")
      };
    }) : null;
    const defIdx = hasViews && r.selectedView ? Math.max(0, r.views.findIndex(function(v) {
      return v.id === r.selectedView;
    })) : 0;
    const item = {
      lib,
      id,
      title,
      cat,
      cat2,
      hair,
      desc,
      en,
      thumb: galFixPath(thumb, "thumb", dir),
      full: galFixPath(full, "full", dir),
      nsfw: Boolean(r["\u654F\u611F"]) || GAL.nsfwRe.test(cat + " " + cat2),
      search: [rd(r, "search", [/^检索$|search/i]) || galAllText(r), desc, cat, cat2].filter(Boolean).join(" ").toLowerCase()
    };
    if (angles) {
      item.angles = angles;
      item.cur = defIdx < 0 ? 0 : defIdx;
    }
    return item;
  });
}
async function galEnsureLib(lib) {
  if (GAL.items[lib]) return GAL.items[lib];
  if (!GAL.promises[lib]) {
    GAL.promises[lib] = (async function() {
      const raw = await galLoadRaw(lib);
      const items = lib === "pose" ? galNormPose(raw) : galNormGeneric(lib, raw);
      GAL.items[lib] = items;
      return items;
    })().catch(function(e) {
      delete GAL.promises[lib];
      throw e;
    });
  }
  return GAL.promises[lib];
}
async function galRefreshLib(lib) {
  delete GAL.items[lib];
  delete GAL.promises[lib];
  galCacheDel("cache_v1_" + lib);
  GAL.manifestLoaded = false;
  GAL.bases = GAL.sources.slice();
  return galEnsureLib(lib);
}
function galThumbPath(it) {
  if (it.angles && it.angles.length) return it.angles[it.cur] && it.angles[it.cur].thumb || it.thumb || "";
  return it.thumb || "";
}
function galFullPath(it) {
  if (it.angles && it.angles.length) return it.angles[it.cur] && it.angles[it.cur].full || it.angles[it.cur] && it.angles[it.cur].thumb || it.full || "";
  return it.full || it.thumb || "";
}
async function galFetchBlob(rel) {
  const urls = isAbsUrl(rel) ? [rel] : GAL.bases.map(function(b) {
    return b + rel;
  });
  let lastErr = null;
  for (let i = 0; i < urls.length; i++) {
    try {
      const res = await fetch(urls[i], { credentials: "omit", cache: "no-store", signal: galSignal(25e3) });
      if (!res.ok) throw new Error("HTTP " + res.status);
      let blob = await res.blob();
      if (!blob.type || blob.type.indexOf("image/") !== 0) blob = new Blob([blob], { type: galMime(rel) });
      return blob;
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error("\u56FE\u7247\u52A0\u8F7D\u5931\u8D25");
}
var galActive = 0;
var galQueue = [];
function galRunLimited(fn) {
  if (galActive >= 6) {
    return new Promise(function(resolve, reject) {
      galQueue.push(function() {
        galRunLimited(fn).then(resolve, reject);
      });
    });
  }
  galActive++;
  return Promise.resolve().then(fn).finally(function() {
    galActive--;
    const next = galQueue.shift();
    if (next) next();
  });
}
function acquireGalThumb(rel) {
  return galleryBlobCache.acquire(rel, function() {
    return galRunLimited(function() {
      return galFetchBlob(rel);
    }).then(function(blob) {
      return { url: URL.createObjectURL(blob), bytes: blob.size };
    });
  });
}
function galBlobDataUrl(blob) {
  return new Promise(function(resolve, reject) {
    const reader = new FileReader();
    reader.onload = function() {
      resolve(String(reader.result || ""));
    };
    reader.onerror = function() {
      reject(new Error("\u8BFB\u53D6\u5728\u7EBF\u56FE\u7247\u5931\u8D25"));
    };
    reader.readAsDataURL(blob);
  });
}
function galRefDescription(item) {
  const angle = item.angles && item.angles[item.cur] ? item.angles[item.cur].angle : "";
  const base = [item.title, item.desc, item.cat, item.cat2].filter(Boolean).join("\uFF0C");
  if (item.lib === "face") return clipText("\u4EBA\u50CF\u53C2\u8003\uFF1A" + base + "\u3002\u4FDD\u6301\u8BE5\u4EBA\u7269\u7684\u8138\u578B\u3001\u4E94\u5B98\u4E0E\u53D1\u578B", 360);
  if (item.lib === "costume") return clipText("\u670D\u88C5\u53C2\u8003\uFF1A" + base + "\u3002\u4FDD\u7559\u6B3E\u5F0F\u3001\u989C\u8272\u4E0E\u7EC6\u8282", 360);
  if (item.lib === "pose") return clipText("\u59FF\u52BF\u53C2\u8003\uFF1A" + base + (angle ? "\uFF08" + angle + "\u89C6\u89D2\uFF09" : "") + "\u3002\u53EA\u53C2\u8003\u52A8\u4F5C\u4E0E\u6784\u56FE\uFF0C\u4E0D\u8981\u4FDD\u7559\u4EBA\u53F0\u5916\u89C2", 360);
  return clipText(base, 360);
}
function useGalleryBlobUrl(path) {
  const [url, setUrl] = useState("");
  useEffect(function() {
    let alive = true;
    setUrl("");
    if (!path) return function() {
      alive = false;
    };
    const lease = acquireGalThumb(path);
    lease.promise.then(function(u) {
      if (alive) setUrl(u);
    }).catch(function() {
    });
    return function() {
      alive = false;
      lease.release();
    };
  }, [path]);
  return url;
}
function GalleryThumb(props) {
  const url = useGalleryBlobUrl(props.path || "");
  if (!url) return h("div", { className: "iwb-img-ph" }, h(Icon, { name: "image", size: 16 }));
  return h("img", { src: url, alt: props.alt || "", loading: "lazy", draggable: false });
}
function ZoomableImage(props) {
  const kind = props.kind === "gallery" ? "gallery" : "app";
  const path = props.path || "";
  const appUrl = useBlobUrl(kind === "app" ? path : "");
  const galUrl = useGalleryBlobUrl(kind === "gallery" ? path : "");
  const url = kind === "gallery" ? galUrl : appUrl;
  const MIN_SCALE = 1;
  const MAX_SCALE = 8;
  const [scale, setScale] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const wrapRef = useRef(null);
  const imgRef = useRef(null);
  const scaleRef = useRef(1);
  const offsetRef = useRef({ x: 0, y: 0 });
  const dragRef = useRef(null);
  scaleRef.current = scale;
  offsetRef.current = offset;
  function clampScale(v) {
    return Math.max(MIN_SCALE, Math.min(MAX_SCALE, v));
  }
  function clampOffset(next, s) {
    const wrap = wrapRef.current;
    const img = imgRef.current;
    if (!wrap || !img) return next;
    const maxX = Math.max(0, (img.offsetWidth * s - wrap.clientWidth) / 2);
    const maxY = Math.max(0, (img.offsetHeight * s - wrap.clientHeight) / 2);
    return {
      x: Math.max(-maxX, Math.min(maxX, next.x)),
      y: Math.max(-maxY, Math.min(maxY, next.y))
    };
  }
  function applyScale(nextScale, cx2, cy) {
    const prev = scaleRef.current;
    const next = clampScale(nextScale);
    if (Math.abs(next - prev) < 1e-3) return;
    const off = offsetRef.current;
    let nextOffset = off;
    if (next <= 1) {
      nextOffset = { x: 0, y: 0 };
    } else if (cx2 !== void 0 && cy !== void 0) {
      const ratio = next / prev;
      nextOffset = clampOffset({ x: cx2 - (cx2 - off.x) * ratio, y: cy - (cy - off.y) * ratio }, next);
    } else {
      nextOffset = clampOffset(off, next);
    }
    setScale(next);
    setOffset(nextOffset);
  }
  function zoomAtPoint(factor, clientX, clientY) {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const rect = wrap.getBoundingClientRect();
    const cx2 = clientX - (rect.left + rect.width / 2);
    const cy = clientY - (rect.top + rect.height / 2);
    applyScale(scaleRef.current * factor, cx2, cy);
  }
  function resetZoom() {
    setScale(1);
    setOffset({ x: 0, y: 0 });
  }
  useEffect(function() {
    setScale(1);
    setOffset({ x: 0, y: 0 });
    setDragging(false);
    dragRef.current = null;
  }, [path]);
  useEffect(function() {
    const wrap = wrapRef.current;
    if (!wrap) return void 0;
    function onWheel(ev) {
      ev.preventDefault();
      const factor = ev.deltaY < 0 ? 1.15 : 1 / 1.15;
      zoomAtPoint(factor, ev.clientX, ev.clientY);
    }
    wrap.addEventListener("wheel", onWheel, { passive: false });
    return function() {
      wrap.removeEventListener("wheel", onWheel);
    };
  }, [path]);
  function onPointerDown(ev) {
    if (ev.button !== 0 || scaleRef.current <= 1) return;
    dragRef.current = { startX: ev.clientX, startY: ev.clientY, base: offsetRef.current };
    try {
      ev.currentTarget.setPointerCapture(ev.pointerId);
    } catch (e) {
    }
    setDragging(true);
  }
  function onPointerMove(ev) {
    const d = dragRef.current;
    if (!d) return;
    setOffset(clampOffset({
      x: d.base.x + ev.clientX - d.startX,
      y: d.base.y + ev.clientY - d.startY
    }, scaleRef.current));
  }
  function endDrag(ev) {
    if (!dragRef.current) return;
    dragRef.current = null;
    setDragging(false);
    try {
      ev.currentTarget.releasePointerCapture(ev.pointerId);
    } catch (e) {
    }
  }
  function onDoubleClick(ev) {
    if (ev.target && ev.target.closest && ev.target.closest(".iwb-zoom-tools")) return;
    if (scaleRef.current > 1.01) resetZoom();
    else zoomAtPoint(2.5, ev.clientX, ev.clientY);
  }
  return h("div", {
    ref: wrapRef,
    className: cx("iwb-zoom", scale > 1.001 && "zoomed", dragging && "dragging"),
    onPointerDown,
    onPointerMove,
    onPointerUp: endDrag,
    onPointerCancel: endDrag,
    onDoubleClick
  }, [
    url ? h("img", {
      key: "img",
      ref: imgRef,
      src: url,
      alt: props.alt || "",
      className: "iwb-zoom-img",
      draggable: false,
      style: { transform: "translate(" + offset.x.toFixed(2) + "px," + offset.y.toFixed(2) + "px) scale(" + scale + ")" }
    }) : h("div", { key: "loading", className: "iwb-zoom-loading" }, "\u56FE\u7247\u52A0\u8F7D\u4E2D\u2026"),
    h("div", {
      key: "tools",
      className: "iwb-zoom-tools",
      onPointerDown: function(ev) {
        ev.stopPropagation();
      },
      onDoubleClick: function(ev) {
        ev.stopPropagation();
      }
    }, [
      h("button", {
        key: "out",
        type: "button",
        className: "iwb-zoom-btn",
        title: "\u7F29\u5C0F\uFF08\u6EDA\u8F6E\u5411\u4E0B\uFF09",
        "aria-label": "\u7F29\u5C0F",
        disabled: scale <= 1.001,
        onClick: function() {
          applyScale(scaleRef.current / 1.25);
        }
      }, "\u2212"),
      h("button", {
        key: "pct",
        type: "button",
        className: "iwb-zoom-pct",
        title: "\u70B9\u51FB\u91CD\u7F6E\u4E3A 100%",
        "aria-label": "\u91CD\u7F6E\u7F29\u653E",
        onClick: resetZoom
      }, Math.round(scale * 100) + "%"),
      h("button", {
        key: "in",
        type: "button",
        className: "iwb-zoom-btn",
        title: "\u653E\u5927\uFF08\u6EDA\u8F6E\u5411\u4E0A\uFF09",
        "aria-label": "\u653E\u5927",
        disabled: scale >= MAX_SCALE - 1e-3,
        onClick: function() {
          applyScale(scaleRef.current * 1.25);
        }
      }, "\uFF0B")
    ])
  ]);
}

// src/client/shared/slots.js
function emptySlots() {
  const out = {};
  SLOT_ORDER.forEach(function(s) {
    out[s] = [];
  });
  return out;
}
function activeRefsOf(slots, modeDef) {
  const out = [];
  const list = modeDef && modeDef.slots || [];
  for (let i = 0; i < list.length; i++) {
    const slot = list[i];
    const items = slots[slot] || [];
    for (let j = 0; j < items.length; j++) out.push(Object.assign({}, items[j], { role: slot }));
  }
  return out;
}
function refPayload(ref) {
  const out = {
    type: ref.type,
    role: ref.role || "extra",
    label: ref.label || ref.name || "",
    description: ref.description || "",
    category: ref.category || "",
    id: ref.id || "",
    file: ref.file || "",
    tmpId: ref.tmpId || "",
    historyId: ref.historyId || "",
    roleId: ref.roleId || "",
    refId: ref.refId || "",
    index: ref.index || 0,
    name: ref.name || ""
  };
  if (ref.roleName) out.roleName = ref.roleName;
  if (typeof ref.roleMain === "boolean") out.roleMain = ref.roleMain;
  return out;
}

// src/client/workbench/AssetWorkspace.js
function clamp01(v) {
  return Math.max(0, Math.min(1, v));
}
function loadImageDataUrl(dataUrl) {
  return new Promise(function(resolve, reject) {
    const img = new Image();
    img.onload = function() {
      resolve(img);
    };
    img.onerror = function() {
      reject(new Error("\u56FE\u7247\u52A0\u8F7D\u5931\u8D25\uFF0C\u65E0\u6CD5\u88C1\u526A"));
    };
    img.src = dataUrl;
  });
}
function cornerBackground(data, w, h2) {
  const pts = [];
  const patch = Math.max(1, Math.min(4, Math.floor(Math.min(w, h2) / 16)));
  for (let y = 0; y < patch; y++) {
    for (let x = 0; x < patch; x++) {
      pts.push([x, y], [w - 1 - x, y], [x, h2 - 1 - y], [w - 1 - x, h2 - 1 - y]);
    }
  }
  let r = 0, g = 0, b = 0;
  for (const p of pts) {
    const i = (p[1] * w + p[0]) * 4;
    r += data[i];
    g += data[i + 1];
    b += data[i + 2];
  }
  return { r: r / pts.length, g: g / pts.length, b: b / pts.length };
}
async function detectSubjectBox(sourceDataUrl, tolerance) {
  const img = await loadImageDataUrl(sourceDataUrl);
  const scale = Math.min(1, 720 / Math.max(1, img.naturalWidth, img.naturalHeight));
  const w = Math.max(1, Math.round(img.naturalWidth * scale));
  const h2 = Math.max(1, Math.round(img.naturalHeight * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h2;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(img, 0, 0, w, h2);
  const image = ctx.getImageData(0, 0, w, h2);
  const data = image.data;
  const bg = cornerBackground(data, w, h2);
  const tol = Math.max(8, Math.min(220, Number(tolerance) || 40));
  const tol2 = tol * tol;
  let minX = w, minY = h2, maxX = -1, maxY = -1, count = 0;
  for (let y2 = 0; y2 < h2; y2++) {
    for (let x2 = 0; x2 < w; x2++) {
      const p = (y2 * w + x2) * 4;
      const dr = data[p] - bg.r;
      const dg = data[p + 1] - bg.g;
      const db = data[p + 2] - bg.b;
      if (dr * dr + dg * dg + db * db > tol2 && data[p + 3] > 10) {
        count++;
        if (x2 < minX) minX = x2;
        if (x2 > maxX) maxX = x2;
        if (y2 < minY) minY = y2;
        if (y2 > maxY) maxY = y2;
      }
    }
  }
  if (count < w * h2 * 5e-3 || maxX < minX || maxY < minY) return null;
  const bw = (maxX - minX + 1) / w;
  const bh = (maxY - minY + 1) / h2;
  if (bw < 0.03 || bh < 0.03 || bw * bh > 0.96) return null;
  const pad = 0.015;
  const x = clamp01(minX / w - pad);
  const y = clamp01(minY / h2 - pad);
  const ww = Math.min(1 - x, bw + pad * 2);
  const hh = Math.min(1 - y, bh + pad * 2);
  return { x, y, w: ww, h: hh };
}
async function cropBoxDataUrl(sourceDataUrl, box) {
  const img = await loadImageDataUrl(sourceDataUrl);
  const sx = Math.max(0, Math.round(box.x * img.naturalWidth));
  const sy = Math.max(0, Math.round(box.y * img.naturalHeight));
  const sw = Math.max(1, Math.min(img.naturalWidth - sx, Math.round(box.w * img.naturalWidth)));
  const sh = Math.max(1, Math.min(img.naturalHeight - sy, Math.round(box.h * img.naturalHeight)));
  const canvas = document.createElement("canvas");
  canvas.width = sw;
  canvas.height = sh;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("\u6D4F\u89C8\u5668\u4E0D\u652F\u6301 Canvas\uFF0C\u65E0\u6CD5\u88C1\u526A");
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, sw, sh);
  return canvas.toDataURL("image/png");
}
function AssetWorkspace(props) {
  const history = props.history || [];
  const onRefresh = props.onRefresh;
  const toast = props.toast;
  const [source, setSource] = useState(null);
  const [assetType, setAssetType] = useState("outfitSet");
  const [boxes, setBoxes] = useState([]);
  const [selectedId, setSelectedId] = useState("");
  const [name2, setName] = useState("");
  const [tags, setTags] = useState("");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);
  const [savingStage, setSavingStage] = useState("");
  const [roleBusy, setRoleBusy] = useState(false);
  const [sourceBusy, setSourceBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [dragBox, setDragBox] = useState(null);
  const [transparentBg, setTransparentBg] = useState(true);
  const [detectBusy, setDetectBusy] = useState(false);
  const stageRef = useRef(null);
  const dragRef = useRef(null);
  const fileRef = useRef(null);
  const genConfirm = useGenerateConfirm();
  const typeDef = useMemo(function() {
    return ASSET_TYPES.find(function(t) {
      return t.id === assetType;
    }) || ASSET_TYPES[0];
  }, [assetType]);
  const selectedBox = boxes.find(function(b) {
    return b.id === selectedId;
  }) || null;
  const historyItems = useMemo(function() {
    return history.filter(function(r) {
      return r && r.status === "done" && r.files && r.files[0];
    }).slice(0, 8);
  }, [history]);
  async function refreshAll(silent) {
    if (!onRefresh) return;
    if (!silent) setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      if (!silent) setRefreshing(false);
    }
  }
  useEffect(function() {
    if (onRefresh) onRefresh();
  }, []);
  function resetSource(nextSource, suggestedName) {
    setSource(nextSource);
    setBoxes([]);
    setSelectedId("");
    setDragBox(null);
    dragRef.current = null;
    if (suggestedName !== void 0) setName(suggestedName);
  }
  function onSourceFile(ev) {
    const file = ev.target.files && ev.target.files[0];
    ev.target.value = "";
    if (!file) return;
    if (!/^image\//.test(file.type)) {
      toast("\u53EA\u652F\u6301\u56FE\u7247\u6587\u4EF6", "error");
      return;
    }
    if (file.size > 30 * 1024 * 1024) {
      toast("\u5355\u5F20\u56FE\u7247\u4E0D\u80FD\u8D85\u8FC7 30MB", "error");
      return;
    }
    setSourceBusy(true);
    fileToDataUrl(file).then(function(dataUrl) {
      const base = file.name.replace(/\.[^.]+$/, "") || "\u7D20\u6750\u539F\u56FE";
      resetSource({ dataUrl, name: file.name, baseName: base }, base);
      toast("\u5DF2\u8F7D\u5165\u6E90\u56FE\uFF0C\u53EF\u5728\u56FE\u4E0A\u62D6\u62FD\u6846\u9009\u533A\u57DF", "success");
    }).catch(function(e) {
      toast("\u8BFB\u53D6\u56FE\u7247\u5931\u8D25\uFF1A" + String(e.message || e), "error");
    }).finally(function() {
      setSourceBusy(false);
    });
  }
  async function pickHistory(record) {
    if (sourceBusy) return;
    setSourceBusy(true);
    try {
      const res = await fetch(historyImagePath(record.id, 0), { credentials: "same-origin", cache: "no-store" });
      if (!res.ok) throw new Error("HTTP " + res.status);
      const blob = await res.blob();
      const dataUrl = await fileToDataUrl(blob);
      const base = "\u751F\u6210\u7ED3\u679C-" + String(record.id).slice(-6);
      resetSource({ dataUrl, name: "result.png", baseName: base }, base);
      toast("\u5DF2\u4F7F\u7528\u751F\u6210\u7ED3\u679C\u4F5C\u4E3A\u6E90\u56FE", "success");
    } catch (e) {
      toast("\u8F7D\u5165\u751F\u6210\u7ED3\u679C\u5931\u8D25\uFF1A" + String(e.message || e), "error");
    } finally {
      setSourceBusy(false);
    }
  }
  function clampPoint(ev) {
    const rect = stageRef.current.getBoundingClientRect();
    return {
      x: clamp01((ev.clientX - rect.left) / Math.max(1, rect.width)),
      y: clamp01((ev.clientY - rect.top) / Math.max(1, rect.height))
    };
  }
  function onPointerDown(ev) {
    if (ev.button !== 0 || !source || !stageRef.current) return;
    if (ev.target && ev.target.closest && ev.target.closest(".iwb-box")) return;
    const p = clampPoint(ev);
    dragRef.current = { start: p };
    try {
      ev.currentTarget.setPointerCapture(ev.pointerId);
    } catch (e) {
    }
    setDragBox({ x1: p.x, y1: p.y, x2: p.x, y2: p.y });
    setSelectedId("");
  }
  function onPointerMove(ev) {
    if (!dragRef.current || !stageRef.current) return;
    const p = clampPoint(ev);
    setDragBox({ x1: dragRef.current.start.x, y1: dragRef.current.start.y, x2: p.x, y2: p.y });
  }
  function onPointerUp(ev) {
    if (!dragRef.current || !stageRef.current) return;
    const p = clampPoint(ev);
    const start = dragRef.current.start;
    dragRef.current = null;
    try {
      ev.currentTarget.releasePointerCapture(ev.pointerId);
    } catch (e) {
    }
    setDragBox(null);
    const x = Math.min(start.x, p.x);
    const y = Math.min(start.y, p.y);
    const w = Math.abs(p.x - start.x);
    const h2 = Math.abs(p.y - start.y);
    if (w < 0.015 || h2 < 0.015) return;
    const id = "box-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 6);
    setBoxes(function(prev) {
      const box = {
        id,
        x,
        y,
        w,
        h: h2,
        name: "\u90E8\u4EF6 " + (prev.length + 1),
        typeLabel: typeDef.label
      };
      return prev.concat([box]);
    });
    setSelectedId(id);
  }
  function updateBox(id, patch) {
    setBoxes(function(prev) {
      return prev.map(function(b) {
        return b.id === id ? Object.assign({}, b, patch) : b;
      });
    });
  }
  function removeBox(id) {
    setBoxes(function(prev) {
      return prev.filter(function(b) {
        return b.id !== id;
      });
    });
    if (selectedId === id) setSelectedId("");
  }
  function buildMeta() {
    return {
      category: typeDef.category,
      name: String(name2 || "").trim() || source && source.baseName || "\u672A\u547D\u540D\u7D20\u6750",
      tags,
      description
    };
  }
  async function saveOriginal() {
    if (!source || saving) return;
    setSaving(true);
    try {
      const meta = buildMeta();
      const res = await apiPost("/library/save", {
        category: meta.category,
        name: meta.name,
        tags: meta.tags,
        description: meta.description,
        assetType: typeDef.id,
        images: [{ name: source.name || "\u539F\u56FE", dataUrl: source.dataUrl }]
      });
      toast("\u5DF2\u4FDD\u5B58\u539F\u56FE\u5230\u672C\u5730\u7D20\u6750\u5E93", "success");
      if (props.onSaved) props.onSaved(res && res.entry);
      await refreshAll(true);
    } catch (e) {
      toast("\u4FDD\u5B58\u5931\u8D25\uFF1A" + String(e.message || e), "error");
    } finally {
      setSaving(false);
    }
  }
  async function createRoleFromSource() {
    if (!source || roleBusy || saving) return;
    setRoleBusy(true);
    try {
      const roleName = String(name2 || "").trim() || source.baseName || "\u672A\u547D\u540D\u89D2\u8272";
      const res = await apiPost("/roles", {
        name: roleName,
        appearance: String(description || "").trim(),
        tags: String(tags || "").trim(),
        status: "\u8349\u7A3F",
        note: "\u4ECE\u7D20\u6750\u521B\u4F5C\u6E90\u56FE\u521B\u5EFA",
        refs: [{
          name: source.name || "source.png",
          label: "\u7D20\u6750\u53C2\u8003\u56FE",
          refRole: "face",
          primary: true,
          dataUrl: source.dataUrl
        }]
      });
      if (!res || !res.role) throw new Error("\u63A5\u53E3\u6CA1\u6709\u8FD4\u56DE\u89D2\u8272");
      toast("\u5DF2\u521B\u5EFA\u89D2\u8272\u300C" + res.role.name + "\u300D\uFF0C\u53EF\u5728\u300C\u89D2\u8272\u5E93\u300D\u7EE7\u7EED\u7F16\u8F91\u6216\u751F\u6210\u5934\u50CF / \u5168\u8EAB\u56FE / \u8F6C\u9762\u677F / \u8868\u60C5", "success");
      if (props.onRoleCreated) props.onRoleCreated(res.role);
    } catch (e) {
      toast("\u521B\u5EFA\u89D2\u8272\u5931\u8D25\uFF1A" + String(e.message || e), "error");
    } finally {
      setRoleBusy(false);
    }
  }
  async function autoDetectBox() {
    if (!source || detectBusy) return;
    setDetectBusy(true);
    try {
      const box = await detectSubjectBox(source.dataUrl, 40);
      if (!box) {
        toast("\u6CA1\u6709\u68C0\u6D4B\u5230\u660E\u663E\u4E3B\u4F53\uFF1A\u80CC\u666F\u53EF\u80FD\u8F83\u590D\u6742\uFF0C\u8BF7\u624B\u52A8\u62D6\u62FD\u6846\u9009", "info");
        return;
      }
      const id = "box-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 6);
      setBoxes(function(prev) {
        return prev.concat([{ id, x: box.x, y: box.y, w: box.w, h: box.h, name: "\u4E3B\u4F53", typeLabel: typeDef.label }]);
      });
      setSelectedId(id);
      toast("\u5DF2\u81EA\u52A8\u6846\u9009\u4E3B\u4F53\uFF0C\u53EF\u7EE7\u7EED\u624B\u52A8\u8C03\u6574\u6216\u76F4\u63A5\u63D0\u53D6", "success");
    } catch (e) {
      toast("\u81EA\u52A8\u6846\u9009\u5931\u8D25\uFF1A" + String(e.message || e), "error");
    } finally {
      setDetectBusy(false);
    }
  }
  async function pollExtractJob(jobId, meta, transparent) {
    setSaving(true);
    try {
      let job = null;
      let failures = 0;
      for (; ; ) {
        setSavingStage("AI \u63D0\u53D6\u4E2D\u2026");
        try {
          job = await apiGet("/job?id=" + encodeURIComponent(jobId));
          failures = 0;
        } catch (e) {
          if (e && e.status === 404) throw new Error("\u63D0\u53D6\u4EFB\u52A1\u4E0D\u5B58\u5728\uFF08\u53EF\u80FD\u5DF2\u8FC7\u671F\uFF09");
          failures++;
          if (failures >= 5) throw e;
          await sleepMs(Math.min(5e3, 700 * Math.pow(2, failures - 1)));
          continue;
        }
        if (!job || job.status !== "running") break;
        if (job.stage) setSavingStage(job.stage);
        await sleepMs(700);
      }
      if (!job || job.status !== "done") {
        const cancelled = job && job.status === "cancelled";
        const err = new Error(cancelled ? "\u5DF2\u53D6\u6D88 AI \u63D0\u53D6" : job && job.error || "AI \u63D0\u53D6\u5931\u8D25");
        err.cancelled = cancelled;
        throw err;
      }
      const result = job.result && typeof job.result === "object" ? job.result : {};
      toast("AI \u5DF2\u63D0\u53D6\u5E76\u4FDD\u5B58\u7D20\u6750\u300C" + (result.name || meta.name) + "\u300D\u5230\u300C" + (CAT_LABELS[meta.category] || meta.category) + "\u300D" + (transparent ? "\uFF08\u900F\u660E\u80CC\u666F PNG\uFF09" : ""), "success");
      setBoxes([]);
      setSelectedId("");
      if (props.onSaved) props.onSaved({ category: result.category || meta.category, id: result.entryId, entryId: result.entryId, name: result.name || meta.name });
      await refreshAll(true);
    } catch (e) {
      if (e && e.cancelled) toast(String(e.message || e), "info");
      else toast("AI \u63D0\u53D6\u5931\u8D25\uFF1A" + String(e.message || e), "error");
    } finally {
      setSaving(false);
      setSavingStage("");
    }
  }
  async function saveExtracted() {
    if (!source || saving) return;
    setSaving(true);
    setSavingStage("\u51C6\u5907\u53C2\u8003\u56FE\u2026");
    try {
      const meta = buildMeta();
      let dataUrl = source.dataUrl;
      if (boxes.length > 0) {
        const minX = Math.min.apply(null, boxes.map(function(b) {
          return b.x;
        }));
        const minY = Math.min.apply(null, boxes.map(function(b) {
          return b.y;
        }));
        const maxX = Math.max.apply(null, boxes.map(function(b) {
          return b.x + b.w;
        }));
        const maxY = Math.max.apply(null, boxes.map(function(b) {
          return b.y + b.h;
        }));
        dataUrl = await cropBoxDataUrl(source.dataUrl, { x: minX, y: minY, w: maxX - minX, h: maxY - minY });
      }
      const previewRes = await apiPost("/library/extract/preview", {
        dataUrl,
        assetType: typeDef.id,
        background: transparentBg ? "transparent" : "opaque",
        name: meta.name,
        tags: meta.tags,
        description: meta.description,
        sourceName: source.name || "\u6E90\u56FE",
        sessionId: resolveActiveSessionId()
      });
      if (!previewRes || !previewRes.confirmToken) throw new Error("\u63A5\u53E3\u6CA1\u6709\u8FD4\u56DE\u786E\u8BA4\u4EE4\u724C");
      setSaving(false);
      setSavingStage("");
      genConfirm.open({
        title: "\u786E\u8BA4 AI \u63D0\u53D6" + (previewRes.preview && previewRes.preview.label ? " \xB7 " + previewRes.preview.label : ""),
        subtitle: "\u8BF7\u6838\u5BF9\u5C06\u53D1\u9001\u7ED9\u6A21\u578B\u7684\u63D0\u793A\u8BCD\u4E0E\u8F93\u51FA\u53C2\u6570\uFF0C\u786E\u8BA4\u540E\u624D\u4F1A\u5F00\u59CB\u63D0\u53D6\u5E76\u4FDD\u5B58\u5230\u7D20\u6750\u5E93",
        preview: previewRes.preview,
        budget: previewRes.budget || null,
        confirmToken: previewRes.confirmToken,
        confirmLabel: "\u786E\u8BA4\u5E76\u63D0\u53D6",
        note: "\u786E\u8BA4\u540E\u4F1A\u8C03\u7528\u5F53\u524D\u751F\u56FE\u6A21\u578B\u63D0\u53D6\u7D20\u6750\u5E76\u5199\u5165\u672C\u5730\u7D20\u6750\u5E93\uFF0C\u53EF\u80FD\u4EA7\u751F\u8D39\u7528\u3002",
        onCancel: function() {
          setSaving(false);
          setSavingStage("");
        },
        onConfirm: async function(token, opts) {
          setSaving(true);
          setSavingStage("\u63D0\u4EA4\u63D0\u53D6\u4EFB\u52A1\u2026");
          let started;
          try {
            started = await apiPost("/library/extract", { confirmToken: token, sessionId: resolveActiveSessionId(), budgetOverride: !!(opts && opts.budgetOverride) });
            if (!started || !started.jobId) throw new Error("\u63A5\u53E3\u6CA1\u6709\u8FD4\u56DE\u4EFB\u52A1 ID");
          } catch (e) {
            setSaving(false);
            setSavingStage("");
            throw e;
          }
          pollExtractJob(started.jobId, meta, transparentBg);
          return started;
        }
      });
    } catch (e) {
      setSaving(false);
      setSavingStage("");
      toast("AI \u63D0\u53D6\u51C6\u5907\u5931\u8D25\uFF1A" + String(e.message || e), "error");
    }
  }
  function dragStyle(d) {
    const x = Math.min(d.x1, d.x2);
    const y = Math.min(d.y1, d.y2);
    return {
      left: x * 100 + "%",
      top: y * 100 + "%",
      width: Math.abs(d.x2 - d.x1) * 100 + "%",
      height: Math.abs(d.y2 - d.y1) * 100 + "%"
    };
  }
  return h(React.Fragment, null, [
    h("div", { key: "layout", className: "iwb-asset-layout" }, [
      h("aside", { key: "src", className: "iwb-side" }, [
        h("div", { key: "hd", className: "iwb-side-head" }, [
          h("div", { key: "t" }, [
            h("div", { key: "a", className: "iwb-side-title" }, props.embedded ? "\u6E90\u56FE" : "AI \u63D0\u53D6\u7D20\u6750"),
            h("div", { key: "b", className: "iwb-side-sub" }, props.embedded ? "\u4E0A\u4F20\u6216\u9009\u62E9\u4E00\u5F20\u751F\u6210\u7ED3\u679C" : "\u4E0A\u4F20\u6216\u9009\u4E00\u5F20\u751F\u6210\u7ED3\u679C\uFF0C\u63D0\u53D6\u6210\u5E72\u51C0\u7D20\u6750\u5E76\u4FDD\u5B58\u5230\u7D20\u6750\u5E93")
          ]),
          h("button", {
            key: "u",
            type: "button",
            className: "iwb-btn small",
            disabled: sourceBusy,
            onClick: function() {
              if (fileRef.current) fileRef.current.click();
            }
          }, [h(Icon, { key: "i", name: "upload", size: 13 }), sourceBusy ? "\u8F7D\u5165\u4E2D\u2026" : "\u4E0A\u4F20"]),
          h("input", { key: "f", ref: fileRef, type: "file", accept: "image/*", style: { display: "none" }, onChange: onSourceFile })
        ]),
        h("div", { key: "list", className: "iwb-shelf-list" }, [
          source ? h("div", { key: "cur", className: "iwb-source-card" }, [
            h("img", { key: "im", src: source.dataUrl, alt: source.name || "\u6E90\u56FE" }),
            h("div", { key: "m", className: "iwb-row" }, [
              h("span", { key: "n", className: "iwb-asset-name", style: { flex: 1 }, title: source.name || "\u6E90\u56FE" }, source.name || "\u6E90\u56FE"),
              h("button", { key: "x", type: "button", className: "iwb-btn tiny", onClick: function() {
                resetSource(null, "");
              } }, "\u6E05\u9664")
            ])
          ]) : h("div", { key: "empty", className: "iwb-empty" }, [
            h("div", { key: "a" }, "\u8FD8\u6CA1\u6709\u6E90\u56FE"),
            h("div", { key: "b", className: "iwb-empty-sub" }, "\u70B9\u51FB\u4E0A\u65B9\u300C\u4E0A\u4F20\u300D\u9009\u62E9\u56FE\u7247")
          ]),
          h("div", { key: "histt", className: "iwb-row", style: { padding: "8px 4px 2px", alignItems: "center" } }, [
            h("span", { key: "t", className: "iwb-side-sub", style: { flex: 1 } }, "\u6700\u8FD1\u751F\u6210\u7ED3\u679C"),
            h("button", {
              key: "r",
              type: "button",
              className: "iwb-btn tiny",
              disabled: refreshing,
              title: "\u5237\u65B0\u6700\u8FD1\u751F\u6210\u7ED3\u679C\u4E0E\u672C\u5730\u7D20\u6750\u5E93",
              onClick: function() {
                refreshAll(false);
              }
            }, refreshing ? "\u5237\u65B0\u4E2D\u2026" : "\u5237\u65B0")
          ]),
          historyItems.length === 0 ? h("div", { key: "h0", className: "iwb-empty-sub", style: { padding: "4px" } }, "\u6682\u65E0\u751F\u6210\u7ED3\u679C") : historyItems.map(function(r) {
            return h("button", {
              key: r.id,
              type: "button",
              className: "iwb-asset-card",
              title: r.prompt || "",
              onClick: function() {
                pickHistory(r);
              }
            }, [
              h("div", { key: "th", className: "iwb-asset-thumb" }, h(Img, { path: historyImagePath(r.id, 0), alt: r.prompt || "" })),
              h("div", { key: "m", className: "iwb-asset-meta" }, [
                h("div", { key: "n", className: "iwb-asset-name", title: r.prompt || "\u751F\u6210\u7ED3\u679C" }, r.prompt || "\u751F\u6210\u7ED3\u679C"),
                h("div", { key: "t", className: "iwb-asset-tag" }, formatTime(r.updatedAt || r.createdAt))
              ])
            ]);
          })
        ])
      ]),
      h("main", { key: "stage", className: "iwb-canvas" }, [
        h("div", { key: "hd", className: "iwb-section-head" }, [
          h("div", { key: "l" }, [
            h("span", { key: "a", className: "iwb-section-title" }, "\u533A\u57DF\u9009\u62E9"),
            h("span", { key: "b", className: "iwb-section-sub" }, boxes.length ? "\u5DF2\u6846\u9009 " + boxes.length + " \u4E2A\u533A\u57DF\uFF08\u63D0\u53D6\u65F6\u5408\u5E76\u88C1\u5207\uFF09" : "\u53EF\u9009\uFF1A\u5728\u56FE\u4E0A\u6309\u4F4F\u62D6\u62FD\u6846\u9009\u8981\u63D0\u53D6\u7684\u8303\u56F4")
          ]),
          h("div", { key: "r", className: "iwb-row" }, [
            source ? h("button", { key: "auto", type: "button", className: "iwb-btn tiny", disabled: detectBusy, onClick: autoDetectBox }, detectBusy ? "\u68C0\u6D4B\u4E2D\u2026" : "\u81EA\u52A8\u6846\u9009\u4E3B\u4F53") : null,
            boxes.length ? h("button", { key: "c", type: "button", className: "iwb-btn tiny", onClick: function() {
              setBoxes([]);
              setSelectedId("");
            } }, "\u6E05\u7A7A\u6846\u9009") : null
          ])
        ]),
        h("div", { key: "body", className: "iwb-asset-stage" }, source ? h("div", {
          key: "canvas",
          className: "iwb-asset-stage-canvas",
          ref: stageRef,
          onPointerDown,
          onPointerMove,
          onPointerUp,
          onPointerCancel: onPointerUp
        }, [
          h("img", { key: "img", src: source.dataUrl, alt: source.name || "\u6E90\u56FE", draggable: false }),
          boxes.map(function(box) {
            return h("div", {
              key: box.id,
              className: cx("iwb-box", selectedId === box.id && "active"),
              style: { left: box.x * 100 + "%", top: box.y * 100 + "%", width: box.w * 100 + "%", height: box.h * 100 + "%" },
              onPointerDown: function(ev) {
                ev.stopPropagation();
                setSelectedId(box.id);
              }
            }, [
              h("span", { key: "l", className: "iwb-box-label" }, box.name || "\u533A\u57DF"),
              h("button", {
                key: "x",
                type: "button",
                className: "iwb-box-x",
                title: "\u5220\u9664\u6846\u9009",
                onPointerDown: function(ev) {
                  ev.stopPropagation();
                },
                onClick: function(ev) {
                  ev.stopPropagation();
                  removeBox(box.id);
                }
              }, h(Icon, { name: "x", size: 10 }))
            ]);
          }),
          dragBox ? h("div", { key: "dragging", className: "iwb-box dragging", style: dragStyle(dragBox) }) : null
        ]) : h("div", { key: "empty", className: "iwb-empty iwb-asset-empty" }, [
          h(Icon, { key: "i", name: "image", size: 30 }),
          h("div", { key: "a" }, "\u4ECE\u5DE6\u4FA7\u4E0A\u4F20\u56FE\u7247\uFF0C\u6216\u9009\u62E9\u4E00\u5F20\u751F\u6210\u7ED3\u679C"),
          h("div", { key: "b", className: "iwb-empty-sub" }, "\u8F7D\u5165\u540E\u53EF\u6574\u56FE AI \u63D0\u53D6\uFF0C\u6216\u62D6\u62FD\u6846\u9009\u8981\u63D0\u53D6\u7684\u670D\u88C5\u3001\u53D1\u578B\u3001\u59FF\u52BF\u3001\u573A\u666F\u6216\u9053\u5177")
        ]))
      ]),
      h("aside", { key: "form", className: "iwb-right" }, [
        h("div", { key: "hd", className: "iwb-section-head" }, [
          h("span", { key: "t", className: "iwb-section-title" }, "\u7D20\u6750\u4FE1\u606F"),
          h("span", { key: "s", className: "iwb-section-sub" }, typeDef.label)
        ]),
        h("div", { key: "form", className: "iwb-prompt-form" }, [
          h("div", { key: "type", className: "iwb-field" }, [
            h("span", { key: "l", className: "iwb-field-label" }, "\u7D20\u6750\u7C7B\u578B"),
            h("div", { key: "g", className: "iwb-type-grid" }, ASSET_TYPES.map(function(t) {
              return h("button", {
                key: t.id,
                type: "button",
                className: cx("iwb-type-btn", assetType === t.id && "active"),
                title: t.hint,
                onClick: function() {
                  setAssetType(t.id);
                }
              }, t.label);
            }))
          ]),
          h(
            Field,
            { key: "name", label: "\u7D20\u6750\u540D\u79F0", hint: typeDef.hint },
            h("input", { type: "text", className: "iwb-input", value: name2, placeholder: "\u4F8B\u5982\uFF1A\u5B66\u9662\u5236\u670D\u5957\u88C5", onChange: function(e) {
              setName(e.target.value);
            } })
          ),
          source ? h("div", { key: "role-asset", className: "iwb-role-asset" }, [
            h("div", { key: "tx", className: "iwb-role-asset-tx" }, [
              h("div", { key: "t", className: "iwb-role-asset-title" }, "\u4E5F\u53EF\u4EE5\u4FDD\u5B58\u4E3A\u89D2\u8272"),
              h("div", { key: "h", className: "iwb-field-hint" }, "\u7528\u5F53\u524D\u6E90\u56FE\u521B\u5EFA\u89D2\u8272\u8349\u7A3F\uFF0C\u540E\u7EED\u53EF\u751F\u6210\u5934\u50CF / \u5168\u8EAB\u56FE / \u8F6C\u9762\u677F / \u8868\u60C5")
            ]),
            h("button", {
              key: "b",
              type: "button",
              className: "iwb-btn small",
              disabled: roleBusy || saving,
              onClick: createRoleFromSource
            }, roleBusy ? "\u521B\u5EFA\u4E2D\u2026" : "\u521B\u5EFA\u89D2\u8272")
          ]) : null,
          selectedBox ? h(
            Field,
            { key: "boxname", label: "\u5F53\u524D\u533A\u57DF\u540D\u79F0" },
            h("input", {
              type: "text",
              className: "iwb-input",
              value: selectedBox.name,
              placeholder: "\u4F8B\u5982\uFF1A\u4E0A\u8863 / \u767E\u8936\u88D9",
              onChange: function(e) {
                updateBox(selectedBox.id, { name: e.target.value });
              }
            })
          ) : null,
          h("div", { key: "cutout", className: "iwb-field" }, [
            h("label", { key: "l", className: "iwb-check-row" }, [
              h("input", { key: "i", type: "checkbox", checked: transparentBg, onChange: function(e) {
                setTransparentBg(e.target.checked);
              } }),
              h("span", { key: "t" }, "\u900F\u660E\u80CC\u666F PNG\uFF08\u751F\u6210\u62A0\u56FE\u7D20\u6750\uFF09")
            ]),
            h("span", { key: "h", className: "iwb-field-hint" }, "\u52FE\u9009\u540E\u5411\u6A21\u578B\u8BF7\u6C42\u900F\u660E\u80CC\u666F PNG\uFF0C\u9002\u5408\u76F4\u63A5\u5F53\u7D20\u6750\u53C2\u8003\uFF1B\u53D6\u6D88\u5219\u751F\u6210\u7EAF\u8272\u80CC\u666F\u3002")
          ]),
          h("details", { key: "more", className: "iwb-asset-more" }, [
            h("summary", { key: "s" }, "\u66F4\u591A\u7D20\u6750\u4FE1\u606F\uFF08\u6807\u7B7E\u3001\u63CF\u8FF0\uFF09"),
            h("div", { key: "body", className: "iwb-asset-more-body" }, [
              h(
                Field,
                { key: "tags", label: "\u6807\u7B7E", hint: "\u7528\u9017\u53F7\u5206\u9694\uFF0C\u4F8B\u5982\uFF1A\u5B66\u9662, \u6C34\u624B\u670D, \u767E\u8936\u88D9" },
                h("input", { type: "text", className: "iwb-input", value: tags, placeholder: "\u5B66\u9662, \u6C34\u624B\u670D, \u767E\u8936\u88D9", onChange: function(e) {
                  setTags(e.target.value);
                } })
              ),
              h(
                Field,
                { key: "desc", label: "\u5916\u89C2\u63CF\u8FF0", hint: "\u4F1A\u5199\u5165\u540E\u7EED\u751F\u6210\u7684\u53C2\u8003\u56FE\u8BF4\u660E" },
                h("textarea", { className: "iwb-textarea", rows: 3, value: description, placeholder: "\u63CF\u8FF0\u6B3E\u5F0F\u3001\u989C\u8272\u3001\u6750\u8D28\u4E0E\u7EC6\u8282", onChange: function(e) {
                  setDescription(e.target.value);
                } })
              )
            ])
          ])
        ]),
        h("div", { key: "ft", className: "iwb-prompt-footer" }, [
          h("div", { key: "act", className: "iwb-gen-actions" }, [
            h("button", {
              key: "orig",
              type: "button",
              className: "iwb-btn",
              disabled: !source || saving,
              title: "\u4E0D\u88C1\u526A\uFF0C\u76F4\u63A5\u628A\u6574\u5F20\u6E90\u56FE\u4FDD\u5B58\u5230\u672C\u5730\u7D20\u6750\u5E93",
              onClick: saveOriginal
            }, "\u4FDD\u5B58\u539F\u56FE"),
            h("button", {
              key: "ext",
              type: "button",
              className: "iwb-btn primary big",
              disabled: !source || saving,
              title: "\u8C03\u7528\u751F\u56FE\u6A21\u578B\u628A\u670D\u88C5 / \u7D20\u6750\u63D0\u53D6\u6210\u5E72\u51C0\u7684\u7D20\u6750\u56FE\u5E76\u4FDD\u5B58\u5230\u672C\u5730\u7D20\u6750\u5E93\uFF08\u4F1A\u8BA1\u8D39\uFF09",
              onClick: saveExtracted
            }, saving ? savingStage || "AI \u63D0\u53D6\u4E2D\u2026" : "AI \u63D0\u53D6\u5E76\u4FDD\u5B58" + (boxes.length ? "\uFF08\u5408\u5E76 " + boxes.length + " \u6846\uFF09" : ""))
          ]),
          h("div", { key: "hint", className: "iwb-foot-hint" }, source && source.dataUrl ? "\u5C06\u8C03\u7528\u751F\u56FE\u6A21\u578B\uFF08\u6D88\u8017\u989D\u5EA6\uFF09\u5E76\u4FDD\u5B58\u5230 library/" + typeDef.category + "/" : "\u5148\u4E0A\u4F20\u6216\u9009\u62E9\u6E90\u56FE")
        ])
      ])
    ]),
    h(GenerateConfirmModal, {
      key: "extract-confirm",
      request: genConfirm.request,
      busy: genConfirm.busy,
      error: genConfirm.error,
      onCancel: genConfirm.cancel,
      onConfirm: genConfirm.confirm
    })
  ]);
}

// src/client/workbench/AssetLibraryWorkspace.js
function AssetLibraryWorkspace(props) {
  const toast = props.toast;
  const onChanged = props.onChanged;
  const onAnalyzeReference = props.onAnalyzeReference;
  const history = props.history || [];
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("all");
  const [tag, setTag] = useState("");
  const [favoriteOnly, setFavoriteOnly] = useState(false);
  const [sort, setSort] = useState("updated");
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [counts, setCounts] = useState({});
  const [favoriteCount, setFavoriteCount] = useState(0);
  const [tagFacets, setTagFacets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [selectedKey, setSelectedKey] = useState("");
  const [detail, setDetail] = useState(null);
  const [detailFile, setDetailFile] = useState("");
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailArmed, setDetailArmed] = useState(false);
  const [detailMoveCat, setDetailMoveCat] = useState("outfits");
  const [checked, setChecked] = useState({});
  const [batchCat, setBatchCat] = useState("outfits");
  const [batchArmed, setBatchArmed] = useState(false);
  const [batchBusy, setBatchBusy] = useState(false);
  const [editEntry, setEditEntry] = useState(null);
  const [addModal, setAddModal] = useState(null);
  const [extractOpen, setExtractOpen] = useState(false);
  const [reextractState, setReextractState] = useState(null);
  const [dragOver, setDragOver] = useState(false);
  const querySeq = useRef(0);
  const detailSeq = useRef(0);
  const dragDepth = useRef(0);
  const extractDialogRef = useRef(null);
  useDialogA11y(extractOpen, function() {
    setExtractOpen(false);
  }, extractDialogRef);
  async function loadPage(offset, append, forcedSeq) {
    const seq = forcedSeq === void 0 ? ++querySeq.current : forcedSeq;
    if (append) setLoadingMore(true);
    else setLoading(true);
    const params = new URLSearchParams();
    params.set("summary", "1");
    params.set("limit", String(LIB_PAGE_SIZE));
    params.set("offset", String(offset || 0));
    params.set("sort", sort);
    if (String(query || "").trim()) params.set("query", String(query).trim());
    if (category && category !== "all") params.set("category", category);
    if (tag) params.set("tag", tag);
    if (favoriteOnly) params.set("favorite", "1");
    try {
      const r = await apiGet("/library?" + params.toString());
      if (seq !== querySeq.current) return;
      const incoming = r && r.items || [];
      if (append) {
        setItems(function(prev) {
          const seen = new Set(prev.map(libraryKey));
          return prev.concat(incoming.filter(function(it) {
            return !seen.has(libraryKey(it));
          }));
        });
      } else {
        setItems(incoming);
      }
      setTotal(Number(r && r.total) || 0);
      setCounts(r && r.counts || {});
      setFavoriteCount(Number(r && r.favoriteCount) || 0);
      setTagFacets(r && r.tags || []);
      setError("");
    } catch (e) {
      if (seq !== querySeq.current) return;
      setError(String(e && e.message || e));
      if (!append) setItems([]);
    } finally {
      if (seq === querySeq.current) {
        setLoading(false);
        setLoadingMore(false);
      }
    }
  }
  useEffect(function() {
    const seq = ++querySeq.current;
    const timer = setTimeout(function() {
      loadPage(0, false, seq);
    }, String(query || "").trim() ? 250 : 0);
    return function() {
      clearTimeout(timer);
    };
  }, [query, category, tag, favoriteOnly, sort]);
  useEffect(function() {
    setChecked({});
    setBatchArmed(false);
    setDetailArmed(false);
  }, [query, category, tag, favoriteOnly, sort]);
  async function notifyChanged() {
    if (!onChanged) return;
    try {
      await onChanged();
    } catch (e) {
    }
  }
  async function loadDetail(cat, id, key) {
    const seq = ++detailSeq.current;
    setDetailLoading(true);
    try {
      const r = await apiGet("/library/" + encodeURIComponent(cat) + "/" + encodeURIComponent(id));
      if (seq !== detailSeq.current) return;
      const e = r && r.entry;
      if (!e) throw new Error("\u7D20\u6750\u4E0D\u5B58\u5728");
      setDetail(e);
      setDetailFile(function(prev) {
        const list = e.images || [];
        return prev && list.some(function(img) {
          return img.file === prev;
        }) ? prev : e.cover || list[0] && list[0].file || "";
      });
      setDetailMoveCat(CATS.indexOf(e.category) >= 0 ? e.category : CATS[0]);
    } catch (e) {
      if (seq !== detailSeq.current) return;
      setDetail(null);
      if (toast) toast("\u8BFB\u53D6\u7D20\u6750\u8BE6\u60C5\u5931\u8D25\uFF1A" + String(e && e.message || e), "error");
    } finally {
      if (seq === detailSeq.current) setDetailLoading(false);
    }
  }
  function clearDetail() {
    detailSeq.current++;
    setSelectedKey("");
    setDetail(null);
    setDetailFile("");
    setDetailLoading(false);
    setDetailArmed(false);
  }
  function selectEntry(entry) {
    if (!entry) return;
    const key = libraryKey(entry);
    setSelectedKey(key);
    setDetail(null);
    setDetailArmed(false);
    setDetailFile(entry.cover || entry.images && entry.images[0] && entry.images[0].file || "");
    loadDetail(entry.category, entry.id, key);
  }
  async function refreshAll(silent) {
    if (!silent) setRefreshing(true);
    try {
      await loadPage(0, false);
      if (detail) await loadDetail(detail.category, detail.id, libraryKey(detail));
    } finally {
      if (!silent) setRefreshing(false);
    }
  }
  function syncDetailAfterUpdate(oldKey, updated) {
    if (!updated || selectedKey !== oldKey) return;
    setSelectedKey(libraryKey(updated));
    setDetail(updated);
    const list = updated.images || [];
    setDetailFile(function(prev) {
      return prev && list.some(function(img) {
        return img.file === prev;
      }) ? prev : updated.cover || list[0] && list[0].file || "";
    });
    setDetailMoveCat(CATS.indexOf(updated.category) >= 0 ? updated.category : CATS[0]);
  }
  async function toggleFavorite(entry) {
    if (!entry) return;
    const oldKey = libraryKey(entry);
    try {
      const r = await apiPut("/library/" + encodeURIComponent(entry.category) + "/" + encodeURIComponent(entry.id), { favorite: !entry.favorite });
      const updated = r && r.entry;
      syncDetailAfterUpdate(oldKey, updated);
      if (toast) toast(updated && updated.favorite ? "\u5DF2\u6536\u85CF\u7D20\u6750" : "\u5DF2\u53D6\u6D88\u6536\u85CF", "success");
      await loadPage(0, false);
      await notifyChanged();
    } catch (e) {
      if (toast) toast("\u6536\u85CF\u5931\u8D25\uFF1A" + String(e && e.message || e), "error");
    }
  }
  async function saveEdit(patch) {
    if (!detail) throw new Error("\u7D20\u6750\u4E0D\u5B58\u5728");
    const r = await apiPut("/library/" + encodeURIComponent(detail.category) + "/" + encodeURIComponent(detail.id), patch);
    const updated = r && r.entry;
    if (!updated) throw new Error("\u63A5\u53E3\u6CA1\u6709\u8FD4\u56DE\u7D20\u6750");
    setSelectedKey(libraryKey(updated));
    setDetail(updated);
    setDetailFile(updated.cover || updated.images && updated.images[0] && updated.images[0].file || "");
    setDetailMoveCat(CATS.indexOf(updated.category) >= 0 ? updated.category : CATS[0]);
    await loadPage(0, false);
    await notifyChanged();
    if (toast) toast("\u7D20\u6750\u5DF2\u66F4\u65B0", "success");
  }
  async function openReextract(entry, file) {
    if (!entry) return;
    const relFile = file || entry.cover || entry.images && entry.images[0] && entry.images[0].file || "";
    const ref = { type: "library", category: entry.category, id: entry.id, file: relFile, name: entry.name, path: libraryFilePath(entry, relFile) };
    setReextractState({ ref, busy: true, result: null, error: "", saving: false });
    try {
      const r = await apiPost("/reference/analyze", {
        source: { category: entry.category, id: entry.id, file: relFile, name: entry.name },
        name: entry.name,
        mode: "free",
        focus: "\u4ECE\u7D20\u6750\u7BA1\u7406\u89D2\u5EA6\u91CD\u65B0\u63D0\u53D6\uFF1A\u5224\u65AD\u6700\u5408\u9002\u7684\u7D20\u6750\u5206\u7C7B\u3001\u7B80\u6D01\u540D\u79F0\u30013-8 \u4E2A\u6807\u7B7E\u548C\u4FBF\u4E8E\u641C\u7D22\u7684\u7D20\u6750\u63CF\u8FF0\uFF1B\u53EA\u63CF\u8FF0\u56FE\u4E2D\u771F\u5B9E\u53EF\u89C1\u5185\u5BB9\u3002",
        force: true
      });
      setReextractState(function(prev) {
        if (!prev || prev.ref !== ref) return prev;
        return Object.assign({}, prev, { busy: false, result: r && r.analysis ? r.analysis : null, error: "" });
      });
    } catch (e) {
      setReextractState(function(prev) {
        if (!prev || prev.ref !== ref) return prev;
        return Object.assign({}, prev, { busy: false, error: String(e && e.message || e) });
      });
    }
  }
  async function applyReextract(analysis) {
    if (!detail || !analysis) return;
    const saveAs = analysis.saveAs && typeof analysis.saveAs === "object" ? analysis.saveAs : {};
    const patch = {
      description: saveAs.description || analysis.summary || detail.description || "",
      tags: Array.isArray(analysis.tags) && analysis.tags.length ? analysis.tags : detail.tags
    };
    if (saveAs.name) patch.name = saveAs.name;
    if (saveAs.category && CATS.indexOf(saveAs.category) >= 0 && saveAs.category !== detail.category) patch.category = saveAs.category;
    setReextractState(function(prev) {
      return prev ? Object.assign({}, prev, { saving: true, error: "" }) : prev;
    });
    try {
      const oldKey = libraryKey(detail);
      const r = await apiPut("/library/" + encodeURIComponent(detail.category) + "/" + encodeURIComponent(detail.id), patch);
      const updated = r && r.entry;
      if (!updated) throw new Error("\u63A5\u53E3\u6CA1\u6709\u8FD4\u56DE\u7D20\u6750");
      syncDetailAfterUpdate(oldKey, updated);
      await loadPage(0, false);
      await notifyChanged();
      setReextractState(null);
      if (toast) toast("\u5DF2\u6839\u636E AI \u91CD\u65B0\u63D0\u53D6\u7ED3\u679C\u66F4\u65B0\u7D20\u6750\u4FE1\u606F", "success");
    } catch (e) {
      setReextractState(function(prev) {
        return prev ? Object.assign({}, prev, { saving: false, error: String(e && e.message || e) }) : prev;
      });
      if (toast) toast("\u66F4\u65B0\u7D20\u6750\u4FE1\u606F\u5931\u8D25\uFF1A" + String(e && e.message || e), "error");
    }
  }
  async function moveDetail() {
    if (!detail || detailMoveCat === detail.category) return;
    try {
      const r = await apiPut("/library/" + encodeURIComponent(detail.category) + "/" + encodeURIComponent(detail.id), { category: detailMoveCat });
      const updated = r && r.entry;
      if (!updated) throw new Error("\u63A5\u53E3\u6CA1\u6709\u8FD4\u56DE\u7D20\u6750");
      setSelectedKey(libraryKey(updated));
      setDetail(updated);
      setDetailFile(updated.cover || updated.images && updated.images[0] && updated.images[0].file || "");
      setDetailMoveCat(CATS.indexOf(updated.category) >= 0 ? updated.category : CATS[0]);
      if (toast) toast("\u5DF2\u79FB\u52A8\u5230\u300C" + (CAT_LABELS[updated.category] || updated.category) + "\u300D", "success");
      await loadPage(0, false);
      await notifyChanged();
    } catch (e) {
      if (toast) toast("\u79FB\u52A8\u5931\u8D25\uFF1A" + String(e && e.message || e), "error");
    }
  }
  async function deleteDetail() {
    if (!detail) return;
    if (!detailArmed) {
      setDetailArmed(true);
      return;
    }
    const target = detail;
    try {
      await apiDelete("/library/" + encodeURIComponent(target.category) + "/" + encodeURIComponent(target.id));
      if (toast) toast("\u5DF2\u5220\u9664\u7D20\u6750\u300C" + target.name + "\u300D\uFF08\u79FB\u5165 .trash/library\uFF09", "success");
      clearDetail();
      await loadPage(0, false);
      await notifyChanged();
    } catch (e) {
      if (toast) toast("\u5220\u9664\u5931\u8D25\uFF1A" + String(e && e.message || e), "error");
      setDetailArmed(false);
    }
  }
  async function handleSavedAsset(saved) {
    await loadPage(0, false);
    await notifyChanged();
    const entry = saved && saved.entry ? saved.entry : saved;
    if (!entry) return;
    const cat = entry.category;
    const id = entry.id || entry.entryId;
    if (!cat || !id) return;
    const key = cat + ":" + id;
    setSelectedKey(key);
    setDetail(null);
    setDetailArmed(false);
    setDetailFile("");
    loadDetail(cat, id, key);
  }
  async function handleImported(entries) {
    await loadPage(0, false);
    await notifyChanged();
    if (entries && entries.length) selectEntry(entries[0]);
  }
  function toggleChecked(key) {
    setBatchArmed(false);
    setChecked(function(prev) {
      const next = Object.assign({}, prev);
      if (next[key]) delete next[key];
      else next[key] = true;
      return next;
    });
  }
  const selectedItems = useMemo(function() {
    return items.filter(function(it) {
      return !!checked[libraryKey(it)];
    });
  }, [items, checked]);
  const allChecked = items.length > 0 && selectedItems.length === items.length;
  function toggleAll() {
    setBatchArmed(false);
    if (allChecked) {
      setChecked({});
      return;
    }
    const next = {};
    items.forEach(function(it) {
      next[libraryKey(it)] = true;
    });
    setChecked(next);
  }
  async function batchMove() {
    if (batchBusy || !selectedItems.length) return;
    setBatchBusy(true);
    let moved = 0;
    let failed = 0;
    const detailOldKey = detail ? libraryKey(detail) : "";
    let updatedDetail = null;
    try {
      for (let i = 0; i < selectedItems.length; i++) {
        const it = selectedItems[i];
        if (it.category === batchCat) continue;
        try {
          const r = await apiPut("/library/" + encodeURIComponent(it.category) + "/" + encodeURIComponent(it.id), { category: batchCat });
          if (r && r.entry) {
            moved++;
            if (detailOldKey === libraryKey(it)) updatedDetail = r.entry;
          }
        } catch (e) {
          failed++;
        }
      }
      if (updatedDetail) {
        setSelectedKey(libraryKey(updatedDetail));
        setDetail(updatedDetail);
        setDetailFile(updatedDetail.cover || "");
        setDetailMoveCat(CATS.indexOf(updatedDetail.category) >= 0 ? updatedDetail.category : CATS[0]);
      }
      if (moved && toast) toast("\u5DF2\u79FB\u52A8 " + moved + " \u4E2A\u7D20\u6750\u5230\u300C" + (CAT_LABELS[batchCat] || batchCat) + "\u300D" + (failed ? "\uFF0C" + failed + " \u4E2A\u5931\u8D25" : ""), failed ? "info" : "success");
      else if (failed && toast) toast(failed + " \u4E2A\u7D20\u6750\u79FB\u52A8\u5931\u8D25", "error");
      setChecked({});
      setBatchArmed(false);
      await loadPage(0, false);
      await notifyChanged();
    } finally {
      setBatchBusy(false);
    }
  }
  async function batchFavorite() {
    if (batchBusy || !selectedItems.length) return;
    setBatchBusy(true);
    let changed = 0;
    let failed = 0;
    try {
      for (let i = 0; i < selectedItems.length; i++) {
        const it = selectedItems[i];
        if (it.favorite) continue;
        try {
          const r = await apiPut("/library/" + encodeURIComponent(it.category) + "/" + encodeURIComponent(it.id), { favorite: true });
          if (r && r.entry) changed++;
        } catch (e) {
          failed++;
        }
      }
      if (toast) {
        if (changed) toast("\u5DF2\u6536\u85CF " + changed + " \u4E2A\u7D20\u6750" + (failed ? "\uFF0C" + failed + " \u4E2A\u5931\u8D25" : ""), failed ? "info" : "success");
        else if (failed) toast(failed + " \u4E2A\u7D20\u6750\u6536\u85CF\u5931\u8D25", "error");
      }
      setBatchArmed(false);
      await loadPage(0, false);
      await notifyChanged();
    } finally {
      setBatchBusy(false);
    }
  }
  async function batchDelete() {
    if (batchBusy || !selectedItems.length) return;
    if (!batchArmed) {
      setBatchArmed(true);
      return;
    }
    setBatchBusy(true);
    let deleted = 0;
    let failed = 0;
    const detailKey = detail ? libraryKey(detail) : "";
    try {
      for (let i = 0; i < selectedItems.length; i++) {
        const it = selectedItems[i];
        try {
          await apiDelete("/library/" + encodeURIComponent(it.category) + "/" + encodeURIComponent(it.id));
          deleted++;
          if (detailKey && detailKey === libraryKey(it)) clearDetail();
        } catch (e) {
          failed++;
        }
      }
      if (deleted && toast) toast("\u5DF2\u5220\u9664 " + deleted + " \u4E2A\u7D20\u6750" + (failed ? "\uFF0C" + failed + " \u4E2A\u5931\u8D25" : ""), failed ? "info" : "success");
      else if (failed && toast) toast(failed + " \u4E2A\u7D20\u6750\u5220\u9664\u5931\u8D25", "error");
      setChecked({});
      setBatchArmed(false);
      await loadPage(0, false);
      await notifyChanged();
    } finally {
      setBatchBusy(false);
    }
  }
  function openAdd(files) {
    setAddModal({
      files: files || [],
      category: category !== "all" && CATS.indexOf(category) >= 0 ? category : "outfits"
    });
  }
  function onDragEnter(ev) {
    if (!hasFileDrop(ev.dataTransfer)) return;
    ev.preventDefault();
    dragDepth.current++;
    setDragOver(true);
  }
  function onDragOver(ev) {
    if (!hasFileDrop(ev.dataTransfer)) return;
    ev.preventDefault();
    ev.dataTransfer.dropEffect = "copy";
  }
  function onDragLeave() {
    if (dragDepth.current <= 0) return;
    dragDepth.current--;
    if (!dragDepth.current) setDragOver(false);
  }
  function onDrop(ev) {
    if (!hasFileDrop(ev.dataTransfer)) return;
    ev.preventDefault();
    dragDepth.current = 0;
    setDragOver(false);
    readDroppedFiles(ev.dataTransfer).then(function(files) {
      const imgs = files.filter(isImageFile);
      if (!imgs.length) {
        if (toast) toast("\u6CA1\u6709\u53EF\u5BFC\u5165\u7684\u56FE\u7247", "error");
        return;
      }
      openAdd(imgs);
    }).catch(function(e) {
      if (toast) toast("\u8BFB\u53D6\u62D6\u5165\u6587\u4EF6\u5931\u8D25\uFF1A" + String(e && e.message || e), "error");
    });
  }
  const totalAll = CATS.reduce(function(n, c) {
    return n + (Number(counts[c]) || 0);
  }, 0);
  const detailImages = detail && detail.images || [];
  const activeDetailFile = detail ? detailFile || detail.cover || detailImages[0] && detailImages[0].file || "" : "";
  const detailPanel = detailLoading && !detail ? h("div", { className: "iwb-empty", style: { margin: "auto" } }, [h("span", { key: "s", className: "iwb-spinner" }), " \u8BFB\u53D6\u7D20\u6750\u8BE6\u60C5\u2026"]) : !detail ? h("div", { className: "iwb-empty iwb-asset-empty", style: { margin: "auto" } }, [
    h(Icon, { key: "i", name: "image", size: 30 }),
    h("div", { key: "a" }, "\u9009\u62E9\u4E00\u4E2A\u7D20\u6750\u67E5\u770B\u8BE6\u60C5"),
    h("div", { key: "b", className: "iwb-empty-sub" }, "\u652F\u6301\u7F16\u8F91\u540D\u79F0\u3001\u6807\u7B7E\u3001\u63CF\u8FF0\u3001\u5C01\u9762\u3001\u90E8\u4EF6\uFF0C\u79FB\u52A8\u5206\u7C7B\u6216\u6279\u91CF\u7BA1\u7406")
  ]) : h(React.Fragment, null, [
    h("div", { key: "head", className: "iwb-section-head iwb-lib-detail-head" }, [
      h("div", { key: "l", style: { minWidth: 0 } }, [
        h("div", { key: "a", className: "iwb-section-title", style: { whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }, title: detail.name }, detail.name),
        h("div", { key: "b", className: "iwb-section-sub" }, (CAT_LABELS[detail.category] || detail.category) + (LIB_ASSET_TYPES[detail.assetType] && LIB_ASSET_TYPES[detail.assetType] !== (CAT_LABELS[detail.category] || detail.category) ? " \xB7 " + LIB_ASSET_TYPES[detail.assetType] : "") + " \xB7 " + (detail.kind === "file" ? "\u6563\u56FE" : "\u6587\u4EF6\u5939\u7D20\u6750"))
      ]),
      h("div", { key: "r", className: "iwb-row" }, [
        h("button", { key: "fav", type: "button", className: cx("iwb-icon-btn tiny", detail.favorite && "iwb-lib-fav-on"), title: detail.favorite ? "\u53D6\u6D88\u6536\u85CF" : "\u6536\u85CF\u7D20\u6750", onClick: function() {
          toggleFavorite(detail);
        } }, h(Icon, { name: "star", size: 14 })),
        h("button", { key: "x", type: "button", className: "iwb-icon-btn tiny", title: "\u5173\u95ED\u8BE6\u60C5", "aria-label": "\u5173\u95ED\u8BE6\u60C5", onClick: clearDetail }, h(Icon, { name: "x", size: 13 }))
      ])
    ]),
    h("div", { key: "body", className: "iwb-lib-detail-body" }, [
      h("button", {
        key: "mainimg",
        type: "button",
        className: "iwb-lib-detail-img",
        title: "\u70B9\u51FB\u653E\u5927\u67E5\u770B",
        onClick: function() {
          if (props.onOpenImage && activeDetailFile) props.onOpenImage(libraryFilePath(detail, activeDetailFile), detail.name);
        }
      }, h(Img, { key: "im", path: libraryFilePath(detail, activeDetailFile), alt: detail.name })),
      detailImages.length > 1 ? h("div", { key: "thumbs", className: "iwb-lib-gallery" }, detailImages.map(function(img) {
        const active = img.file === activeDetailFile;
        return h("button", { key: img.file, type: "button", className: cx("iwb-lib-thumb", active && "active"), title: img.file, onClick: function() {
          setDetailFile(img.file);
        } }, h(Img, { path: libraryFilePath(detail, img.file), alt: detail.name }));
      })) : null,
      h("div", { key: "meta", className: "iwb-lib-meta" }, [
        h("div", { key: "counts", className: "iwb-lib-meta-row" }, [
          h("span", { key: "imgs" }, "\u56FE\u7247 " + detailImages.length + " \u5F20"),
          h("span", { key: "uses" }, "\u4F7F\u7528 " + (Number(detail.usageCount) || 0) + " \u6B21"),
          h("span", { key: "upd" }, "\u66F4\u65B0 " + (formatTime(detail.updatedAt) || "\u2014"))
        ]),
        detail.lastUsedAt ? h("div", { key: "used", className: "iwb-lib-meta-row" }, "\u6700\u8FD1\u4F7F\u7528 " + formatTime(detail.lastUsedAt)) : null,
        h("div", { key: "tags", className: "iwb-lib-detail-tags" }, detail.tags && detail.tags.length ? detail.tags.map(function(t) {
          return h("span", { key: t, className: "iwb-chip" }, t);
        }) : [h("span", { key: "none", className: "iwb-empty-sub" }, "\u6682\u65E0\u6807\u7B7E")]),
        detail.description ? h("div", { key: "desc", className: "iwb-lib-desc" }, detail.description) : null,
        detail.pieces && detail.pieces.length ? h("div", { key: "pieces", className: "iwb-lib-pieces" }, [
          h("div", { key: "t", className: "iwb-field-label" }, "\u90E8\u4EF6\u4FE1\u606F")
        ].concat(detail.pieces.map(function(p, i) {
          return h("div", { key: i, className: "iwb-lib-piece" }, [
            h("span", { key: "n" }, p.name || "\u90E8\u4EF6 " + (i + 1)),
            p.label ? h("span", { key: "l", className: "iwb-pill" }, p.label) : null,
            p.cutout ? h("span", { key: "c", className: "iwb-pill ok" }, "\u900F\u660E") : null
          ]);
        }))) : null
      ])
    ]),
    h("div", { key: "foot", className: "iwb-prompt-footer iwb-lib-detail-foot" }, [
      h("div", { key: "row1", className: "iwb-lib-foot-row" }, [
        h("button", { key: "use", type: "button", className: "iwb-btn primary", onClick: function() {
          if (props.onUseEntry) props.onUseEntry(detail);
        } }, [h(Icon, { key: "i", name: "sparkles", size: 14 }), "\u7528\u4E8E\u521B\u4F5C"]),
        h("button", { key: "edit", type: "button", className: "iwb-btn", onClick: function() {
          setEditEntry(detail);
        } }, [h(Icon, { key: "i", name: "edit", size: 14 }), "\u7F16\u8F91"]),
        onAnalyzeReference ? h("button", {
          key: "analyze",
          type: "button",
          className: "iwb-btn",
          title: "\u7528 DSH \u89C6\u89C9\u6A21\u578B\u7406\u89E3\u5F53\u524D\u7D20\u6750\u56FE\u7247",
          onClick: function() {
            const file = activeDetailFile || detail.cover || detailImages[0] && detailImages[0].file || "";
            onAnalyzeReference({ type: "library", category: detail.category, id: detail.id, file, name: detail.name, path: libraryFilePath(detail, file) });
          }
        }, [h(Icon, { key: "i", name: "sparkles", size: 14 }), "AI \u7406\u89E3"]) : null,
        h("button", {
          key: "reextract",
          type: "button",
          className: "iwb-btn",
          title: "\u7528 DSH \u89C6\u89C9\u6A21\u578B\u91CD\u65B0\u63D0\u53D6\u5206\u7C7B\u3001\u540D\u79F0\u3001\u6807\u7B7E\u4E0E\u63CF\u8FF0",
          disabled: !detail || detailLoading,
          onClick: function() {
            setReextractState(null);
            openReextract(detail, activeDetailFile || detail.cover || detailImages[0] && detailImages[0].file || "");
          }
        }, [h(Icon, { key: "i", name: "sparkles", size: 14 }), "\u91CD\u65B0\u63D0\u53D6"])
      ]),
      h("div", { key: "row2", className: "iwb-lib-foot-row" }, [
        h(
          "select",
          { key: "cat", className: "iwb-input small", value: detailMoveCat, title: "\u79FB\u52A8\u5230\u5206\u7C7B", onChange: function(e) {
            setDetailMoveCat(e.target.value);
          } },
          CATS.map(function(c) {
            return h("option", { key: c, value: c }, "\u79FB\u52A8\u5230 " + (CAT_LABELS[c] || c));
          })
        ),
        h("button", { key: "move", type: "button", className: "iwb-btn small", disabled: detailMoveCat === detail.category, onClick: moveDetail }, [h(Icon, { key: "i", name: "folder", size: 13 }), "\u79FB\u52A8"]),
        h("button", { key: "del", type: "button", className: cx("iwb-btn small danger", detailArmed && "confirm"), onClick: deleteDetail }, [h(Icon, { key: "i", name: "trash", size: 13 }), detailArmed ? "\u786E\u8BA4\u5220\u9664" : "\u5220\u9664"])
      ])
    ])
  ]);
  return h("div", {
    className: "iwb-library-layout",
    onDragEnter,
    onDragOver,
    onDragLeave,
    onDrop
  }, [
    h("aside", { key: "side", className: "iwb-side iwb-lib-side" }, [
      h("div", { key: "head", className: "iwb-side-head" }, [
        h("div", { key: "t" }, [
          h("div", { key: "a", className: "iwb-side-title" }, "\u7D20\u6750\u5E93"),
          h("div", { key: "b", className: "iwb-side-sub" }, "\u7EDF\u4E00\u7BA1\u7406\u672C\u5730\u7D20\u6750")
        ])
      ]),
      h("div", { key: "actions", className: "iwb-lib-side-actions", role: "toolbar", "aria-label": "\u7D20\u6750\u5E93\u64CD\u4F5C" }, [
        h("button", { key: "add", type: "button", className: "iwb-btn small", onClick: function() {
          openAdd([]);
        } }, [h(Icon, { key: "i", name: "plus", size: 13 }), "\u6DFB\u52A0\u7D20\u6750"]),
        h("button", { key: "ext", type: "button", className: "iwb-btn small primary", onClick: function() {
          setExtractOpen(true);
        } }, [h(Icon, { key: "i", name: "sparkles", size: 13 }), "AI \u63D0\u53D6"])
      ]),
      h("div", { key: "nav", className: "iwb-lib-nav" }, [
        h("div", { key: "cats", className: "iwb-lib-nav-section" }, [
          h("div", { key: "t", className: "iwb-lib-nav-title" }, "\u5206\u7C7B"),
          h("button", { key: "all", type: "button", className: cx("iwb-lib-nav-item", category === "all" && !favoriteOnly && "active"), onClick: function() {
            setCategory("all");
            setFavoriteOnly(false);
          } }, [
            h("span", { key: "n" }, "\u5168\u90E8"),
            h("span", { key: "c", className: "iwb-lib-count" }, String(totalAll))
          ])
        ].concat(CATS.map(function(c) {
          return h("button", { key: c, type: "button", className: cx("iwb-lib-nav-item", category === c && "active"), onClick: function() {
            setCategory(c);
            setFavoriteOnly(false);
          } }, [
            h("span", { key: "n" }, CAT_LABELS[c] || c),
            h("span", { key: "c", className: "iwb-lib-count" }, String(Number(counts[c]) || 0))
          ]);
        }))),
        h("div", { key: "favsec", className: "iwb-lib-nav-section" }, [
          h("button", { key: "fav", type: "button", className: cx("iwb-lib-nav-item", favoriteOnly && "active"), onClick: function() {
            setFavoriteOnly(function(v) {
              return !v;
            });
          } }, [
            h("span", { key: "n" }, "\u6536\u85CF"),
            h("span", { key: "c", className: "iwb-lib-count" }, String(favoriteCount))
          ])
        ]),
        h("div", { key: "tags", className: "iwb-lib-nav-section" }, [
          h("div", { key: "t", className: "iwb-lib-nav-title" }, "\u6807\u7B7E"),
          tagFacets.length === 0 ? h("div", { key: "none", className: "iwb-empty-sub", style: { padding: "2px 4px" } }, "\u6682\u65E0\u6807\u7B7E") : null,
          h("div", { key: "chips", className: "iwb-lib-tag-list" }, tagFacets.map(function(t) {
            const active = tag && tag.toLowerCase() === t.name.toLowerCase();
            return h("button", { key: t.name, type: "button", className: cx("iwb-chip", active && "active"), onClick: function() {
              setTag(active ? "" : t.name);
            } }, t.name + " " + t.count);
          }).concat(tag ? [h("button", { key: "clear", type: "button", className: "iwb-chip", onClick: function() {
            setTag("");
          } }, "\u6E05\u9664\u6807\u7B7E")] : []))
        ])
      ])
    ]),
    h("main", { key: "main", className: "iwb-canvas iwb-lib-main" }, [
      h("div", { key: "toolbar", className: "iwb-lib-toolbar", role: "toolbar", "aria-label": "\u7D20\u6750\u5E93\u5DE5\u5177\u680F" }, [
        h(SearchInput, {
          key: "q",
          className: "iwb-lib-search",
          value: query,
          placeholder: "\u641C\u7D22\u540D\u79F0\u3001\u6807\u7B7E\u3001\u63CF\u8FF0",
          onChange: function(e) {
            setQuery(e.target.value);
          },
          onClear: function() {
            setQuery("");
          }
        }),
        h(
          "select",
          { key: "sort", className: "iwb-input small iwb-lib-sort", value: sort, title: "\u6392\u5E8F", "aria-label": "\u6392\u5E8F", onChange: function(e) {
            setSort(e.target.value);
          } },
          LIB_SORT_OPTIONS.map(function(x) {
            return h("option", { key: x[0], value: x[0] }, x[1]);
          })
        ),
        h("button", { key: "ref", type: "button", className: "iwb-btn small", disabled: refreshing || loading, onClick: function() {
          refreshAll(false);
        } }, [
          h(Icon, { key: "i", name: "refresh", size: 13, className: refreshing ? "iwb-spinning" : void 0 }),
          refreshing ? "\u5237\u65B0\u4E2D\u2026" : "\u5237\u65B0"
        ]),
        h("button", { key: "pickall", type: "button", className: "iwb-btn tiny", disabled: !items.length, onClick: toggleAll }, [
          h(Icon, { key: "i", name: allChecked ? "x" : "check", size: 12 }),
          allChecked ? "\u53D6\u6D88\u5168\u9009" : "\u5168\u9009"
        ]),
        h("span", { key: "cnt", className: "iwb-lib-count-text" }, total + " \u4E2A\u7D20\u6750")
      ]),
      selectedItems.length ? h("div", { key: "batch", className: "iwb-lib-batchbar", role: "toolbar", "aria-label": "\u7D20\u6750\u5E93\u6279\u91CF\u64CD\u4F5C" }, [
        h("span", { key: "n", className: "iwb-lib-batch-count" }, "\u5DF2\u9009 " + selectedItems.length + " \u9879"),
        h(
          "select",
          { key: "cat", className: "iwb-input small", value: batchCat, disabled: batchBusy, onChange: function(e) {
            setBatchCat(e.target.value);
          } },
          CATS.map(function(c) {
            return h("option", { key: c, value: c }, CAT_LABELS[c] || c);
          })
        ),
        h("button", { key: "move", type: "button", className: "iwb-btn tiny", disabled: batchBusy, onClick: batchMove }, batchBusy ? "\u5904\u7406\u4E2D\u2026" : "\u79FB\u52A8\u5230"),
        h("button", { key: "fav", type: "button", className: "iwb-btn tiny", disabled: batchBusy, onClick: batchFavorite }, "\u6536\u85CF"),
        h("button", { key: "del", type: "button", className: cx("iwb-btn tiny danger", batchArmed && "confirm"), disabled: batchBusy, onClick: batchDelete }, batchArmed ? "\u518D\u6B21\u70B9\u51FB\u786E\u8BA4\u5220\u9664" : "\u5220\u9664"),
        h("button", { key: "clear", type: "button", className: "iwb-btn tiny", disabled: batchBusy, onClick: function() {
          setChecked({});
          setBatchArmed(false);
        } }, "\u53D6\u6D88\u9009\u62E9")
      ]) : null,
      h("div", { key: "content", className: "iwb-library-content" }, [
        error ? h("div", { key: "err", className: "iwb-empty" }, [
          h("div", { key: "a" }, "\u8BFB\u53D6\u7D20\u6750\u5E93\u5931\u8D25"),
          h("div", { key: "b", className: "iwb-empty-sub" }, error),
          h("button", { key: "r", type: "button", className: "iwb-btn small", onClick: function() {
            loadPage(0, false);
          } }, "\u91CD\u8BD5")
        ]) : loading && !items.length ? h("div", { key: "loading", className: "iwb-empty" }, [h("span", { key: "s", className: "iwb-spinner" }), " \u8BFB\u53D6\u7D20\u6750\u5E93\u2026"]) : items.length === 0 ? h("div", { key: "empty", className: "iwb-empty iwb-asset-empty" }, [
          h(Icon, { key: "i", name: "folder", size: 30 }),
          h("div", { key: "a" }, query || tag || favoriteOnly || category !== "all" ? "\u6CA1\u6709\u5339\u914D\u7684\u7D20\u6750" : "\u7D20\u6750\u5E93\u8FD8\u662F\u7A7A\u7684"),
          h("div", { key: "b", className: "iwb-empty-sub" }, "\u5BFC\u5165\u56FE\u7247\uFF0C\u6216\u7528 AI \u4ECE\u53C2\u8003\u56FE\u4E2D\u63D0\u53D6\u5E72\u51C0\u7D20\u6750"),
          h("div", { key: "acts", className: "iwb-row" }, [
            h("button", { key: "add", type: "button", className: "iwb-btn small", onClick: function() {
              openAdd([]);
            } }, "\u6DFB\u52A0\u7D20\u6750"),
            h("button", { key: "ext", type: "button", className: "iwb-btn small primary", onClick: function() {
              setExtractOpen(true);
            } }, "AI \u63D0\u53D6\u7D20\u6750")
          ])
        ]) : h("div", { key: "grid", className: "iwb-library-grid" }, items.map(function(item) {
          const key = libraryKey(item);
          const selected = selectedKey === key;
          const isChecked = !!checked[key];
          const catLabel = CAT_LABELS[item.category] || item.category;
          const rawTypeLabel = LIB_ASSET_TYPES[item.assetType] || "";
          const typeLabel = rawTypeLabel && rawTypeLabel !== catLabel ? rawTypeLabel : "";
          return h("div", {
            key,
            role: "button",
            tabIndex: 0,
            className: cx("iwb-lib-card", selected && "active", isChecked && "checked"),
            onClick: function() {
              selectEntry(item);
            },
            onKeyDown: function(ev) {
              if (ev.target !== ev.currentTarget) return;
              if (ev.key === "Enter" || ev.key === " ") {
                ev.preventDefault();
                selectEntry(item);
              }
            }
          }, [
            h("input", { key: "ck", type: "checkbox", className: "iwb-lib-check", checked: isChecked, "aria-label": "\u9009\u62E9 " + item.name, onClick: function(e) {
              e.stopPropagation();
            }, onChange: function() {
              toggleChecked(key);
            } }),
            h("button", { key: "fav", type: "button", className: cx("iwb-lib-fav", item.favorite && "on"), title: item.favorite ? "\u53D6\u6D88\u6536\u85CF" : "\u6536\u85CF\u7D20\u6750", "aria-label": item.favorite ? "\u53D6\u6D88\u6536\u85CF" : "\u6536\u85CF\u7D20\u6750", onClick: function(e) {
              e.stopPropagation();
              toggleFavorite(item);
            } }, h(Icon, { name: "star", size: 14 })),
            h("div", { key: "cover", className: "iwb-lib-cover" }, [
              h(Img, { key: "im", path: libraryPath(item), alt: item.name }),
              item.imageCount > 1 ? h("span", { key: "n", className: "iwb-lib-img-count" }, item.imageCount + " \u5F20") : null
            ]),
            h("div", { key: "meta", className: "iwb-lib-card-meta" }, [
              h("div", { key: "name", className: "iwb-lib-card-name", title: item.name }, item.name),
              h("div", { key: "tags", className: "iwb-lib-card-tags" }, [
                h("span", { key: "cat", className: "iwb-pill" }, catLabel),
                typeLabel ? h("span", { key: "type", className: "iwb-pill" }, typeLabel) : null
              ].concat((item.tags || []).slice(0, 2).map(function(t, i) {
                return h("span", { key: "t" + i, className: "iwb-lib-card-tag" }, t);
              })))
            ])
          ]);
        }))
      ]),
      items.length < total ? h("div", { key: "more", className: "iwb-lib-more" }, [
        h("button", { key: "b", type: "button", className: "iwb-btn small", disabled: loadingMore, onClick: function() {
          loadPage(items.length, true);
        } }, loadingMore ? "\u52A0\u8F7D\u4E2D\u2026" : "\u52A0\u8F7D\u66F4\u591A\uFF08\u5DF2\u663E\u793A " + items.length + " / " + total + "\uFF09")
      ]) : null
    ]),
    h("aside", { key: "detail", className: "iwb-right iwb-lib-detail" }, detailPanel),
    dragOver ? h("div", { key: "dropmask", className: "iwb-lib-dropmask" }, [h(Icon, { key: "i", name: "upload", size: 28 }), h("div", { key: "a" }, "\u677E\u5F00\u5BFC\u5165\u56FE\u7247 / \u6587\u4EF6\u5939\u5230\u7D20\u6750\u5E93")]) : null,
    editEntry ? h(AssetEditModal, { key: "edit-" + libraryKey(editEntry), entry: editEntry, toast, onClose: function() {
      setEditEntry(null);
    }, onSave: saveEdit }) : null,
    addModal ? h(AddMaterialModal, { key: "add-modal", files: addModal.files, category: addModal.category, toast, onClose: function() {
      setAddModal(null);
    }, onImported: handleImported }) : null,
    reextractState ? h(ReferenceAnalyzeModal, {
      key: "reextract",
      state: reextractState,
      onClose: function() {
        setReextractState(null);
      },
      onRetry: function() {
        if (detail) openReextract(detail, activeDetailFile || detail.cover || "");
      },
      onUpdateEntry: applyReextract,
      entryActionLabel: "\u66F4\u65B0\u7D20\u6750\u4FE1\u606F"
    }) : null,
    extractOpen ? h(
      "div",
      { key: "extract-modal", className: "iwb-modal-overlay", onMouseDown: function(e) {
        if (e.target === e.currentTarget) setExtractOpen(false);
      } },
      h("div", { className: "iwb-modal iwb-extract-modal", ref: extractDialogRef, tabIndex: -1, role: "dialog", "aria-modal": true, "aria-label": "AI \u63D0\u53D6\u7D20\u6750" }, [
        h("div", { key: "head", className: "iwb-modal-head" }, [
          h("div", { key: "t" }, [
            h("div", { key: "a", className: "iwb-modal-title" }, "AI \u63D0\u53D6\u7D20\u6750"),
            h("div", { key: "b", className: "iwb-modal-sub" }, "\u4E0A\u4F20\u6216\u9009\u62E9\u751F\u6210\u7ED3\u679C\uFF0C\u8C03\u7528\u5F53\u524D\u751F\u56FE\u6A21\u578B\u63D0\u53D6\u5E72\u51C0\u7D20\u6750\u5E76\u4FDD\u5B58\u5230\u7D20\u6750\u5E93")
          ]),
          h("button", { key: "x", type: "button", className: "iwb-icon-btn", "aria-label": "\u5173\u95ED AI \u63D0\u53D6\u7D20\u6750", title: "\u5173\u95ED", onClick: function() {
            setExtractOpen(false);
          } }, h(Icon, { name: "x", size: 18 }))
        ]),
        h("div", { key: "body", className: "iwb-extract-body" }, h(AssetWorkspace, {
          embedded: true,
          history,
          toast,
          onRefresh: function() {
            notifyChanged();
          },
          onSaved: handleSavedAsset,
          onRoleCreated: props.onRoleCreated
        }))
      ])
    ) : null
  ]);
}

// src/client/workbench/PromptPanel.js
function PromptPanel(props) {
  const modeDef = props.modeDef;
  const prompt = props.prompt;
  const setPrompt = props.setPrompt;
  const requirement = props.requirement !== void 0 ? props.requirement : modeDef.requirement || "";
  const defaultRequirement = props.defaultRequirement !== void 0 ? props.defaultRequirement : modeDef.requirement || "";
  const style = props.style;
  const setStyle = props.setStyle;
  const aspect = props.aspect;
  const setAspect = props.setAspect;
  const resolution = props.resolution;
  const setResolution = props.setResolution;
  const count = props.count;
  const setCount = props.setCount;
  const transparent = props.transparent;
  const setTransparent = props.setTransparent;
  const composition = props.composition;
  const composeLoading = props.composeLoading;
  const composeError = props.composeError;
  const busy = props.busy;
  const job = props.job;
  const onGenerate = props.onGenerate;
  const onCancel = props.onCancel;
  const onFillChat = props.onFillChat;
  const maxRefs = props.maxRefs;
  const config = props.config;
  const resolutions = Array.isArray(props.resolutions) && props.resolutions.length ? props.resolutions : RESOLUTIONS;
  const aspects = Array.isArray(props.aspects) && props.aspects.length ? props.aspects : ASPECTS;
  const aspectLabels = props.aspectLabels || ASPECT_LABELS;
  const providerLabel = props.providerLabel || "\u751F\u56FE\u6A21\u578B";
  const project = props.project || null;
  const projects = Array.isArray(props.projects) ? props.projects : [];
  const templates = Array.isArray(props.templates) ? props.templates : [];
  const styles = Array.isArray(props.styles) && props.styles.length ? props.styles : STYLE_PRESETS;
  const styleGroups = props.styleGroups || STYLE_GROUP_LABELS;
  const [tplDelete, setTplDelete] = useState("");
  const assistInfo = props.promptAssist || { available: false, model: "" };
  const [assistState, setAssistState] = useState(null);
  const [chatState, setChatState] = useState(null);
  const assistBusy = !!(assistState && assistState.busy);
  const chatBusy = !!(chatState && chatState.busy);
  const assistMounted = useRef(true);
  const assistRequestRef = useRef(0);
  const chatRequestRef = useRef(0);
  useEffect(function() {
    assistMounted.current = true;
    return function() {
      assistMounted.current = false;
      assistRequestRef.current += 1;
      chatRequestRef.current += 1;
    };
  }, []);
  const modeForAssist = modeDef.id || "";
  useEffect(function() {
    assistRequestRef.current += 1;
    chatRequestRef.current += 1;
    setAssistState(null);
    setChatState(null);
  }, [modeForAssist]);
  function closeAssist() {
    assistRequestRef.current += 1;
    setAssistState(null);
  }
  function runAssist(iteration, goal) {
    if (assistBusy || !assistInfo.available || typeof props.onAssist !== "function") return;
    const nextIteration = typeof iteration === "number" ? iteration : 0;
    const nextGoal = typeof goal === "string" ? goal : "";
    const token = ++assistRequestRef.current;
    setAssistState({ busy: true, iteration: nextIteration, goal: nextGoal, prompt: "", notes: "", error: "", model: "" });
    Promise.resolve(props.onAssist(nextIteration, nextGoal)).then(function(r) {
      if (!assistMounted.current || token !== assistRequestRef.current) return;
      setAssistState({
        busy: false,
        iteration: nextIteration,
        goal: nextGoal,
        prompt: r && r.prompt || "",
        notes: r && r.notes || "",
        error: "",
        model: r && r.model || assistInfo.model || ""
      });
    }).catch(function(e) {
      if (!assistMounted.current || token !== assistRequestRef.current) return;
      setAssistState({
        busy: false,
        iteration: nextIteration,
        goal: nextGoal,
        prompt: "",
        notes: "",
        error: String(e && e.message || e),
        model: ""
      });
    });
  }
  function applyAssist(mode) {
    if (!assistState || !assistState.prompt) return;
    if (mode === "append" && String(prompt || "").trim()) {
      setPrompt(String(prompt).replace(/\s+$/, "") + "\n" + assistState.prompt);
    } else {
      setPrompt(assistState.prompt);
    }
    setAssistState(null);
  }
  function openChat() {
    if (!assistInfo.available) return;
    setAssistState(null);
    setChatState(function(prev) {
      return prev || { messages: [], input: "", busy: false, error: "", model: assistInfo.model || "" };
    });
  }
  function closeChat() {
    chatRequestRef.current += 1;
    setChatState(null);
  }
  function setChatInput(value) {
    setChatState(function(prev) {
      return prev ? Object.assign({}, prev, { input: value, error: "" }) : prev;
    });
  }
  function sendChat(presetText) {
    if (!assistInfo.available || typeof props.onCreativeChat !== "function") return;
    if (chatBusy || !chatState) return;
    const content = String(presetText !== void 0 ? presetText : chatState.input || "").trim();
    if (!content) return;
    const historyMessages = Array.isArray(chatState.messages) ? chatState.messages : [];
    const nextMessages = historyMessages.concat([{ role: "user", content }]).slice(-12);
    const token = ++chatRequestRef.current;
    setChatState({
      messages: nextMessages,
      input: "",
      busy: true,
      error: "",
      model: chatState.model || assistInfo.model || ""
    });
    Promise.resolve(props.onCreativeChat(nextMessages)).then(function(r) {
      if (!assistMounted.current || token !== chatRequestRef.current) return;
      setChatState(function(prev) {
        if (!prev) return prev;
        return Object.assign({}, prev, {
          busy: false,
          error: "",
          model: r && r.model || prev.model || assistInfo.model || "",
          messages: (prev.messages || []).concat([{ role: "assistant", content: r && r.reply || "" }])
        });
      });
    }).catch(function(e) {
      if (!assistMounted.current || token !== chatRequestRef.current) return;
      setChatState(function(prev) {
        return prev ? Object.assign({}, prev, {
          busy: false,
          error: String(e && e.message || e),
          input: content,
          messages: historyMessages
        }) : prev;
      });
    });
  }
  function useChatReply(content) {
    const text = String(content || "").trim();
    if (!text) return;
    setPrompt(text);
    setChatState(null);
  }
  const validation = composition && composition.validation;
  const errors = validation && validation.errors || [];
  const ok = !!(validation && validation.ok);
  const providerCap = props.providerCapabilities || {};
  const perRequest = Math.max(1, Math.round(Number(providerCap.maxImagesPerRequest) || 1));
  const simple = !!props.simple;
  const modeId = modeDef.id || "";
  const currentStylePreset = styles.find(function(s) {
    return s.value === style;
  }) || styles[0] || { label: "", prompt: "" };
  const styleControl = modeDef.showStyles ? h("div", { key: "style", className: "iwb-field" }, [
    h("div", { key: "head", className: "iwb-field-head" }, [
      h("span", { key: "l", className: "iwb-field-label" }, "\u753B\u98CE"),
      h("span", { key: "h", className: "iwb-field-hint", title: currentStylePreset.prompt || "" }, currentStylePreset.prompt || "\u8DDF\u968F\u53C2\u8003\u56FE")
    ]),
    h("select", {
      key: "s",
      className: "iwb-input",
      value: style,
      "aria-label": "\u753B\u98CE\u9884\u8BBE",
      onChange: function(e) {
        setStyle(e.target.value);
      }
    }, styleOptionNodes(styles, styleGroups))
  ]) : null;
  const optionsNode = h(React.Fragment, { key: "options" }, [
    h("div", { key: "opts", className: "iwb-gen-options" }, [
      h("div", { key: "res", className: "iwb-field" }, [
        h("span", { key: "l", className: "iwb-field-label" }, "\u5206\u8FA8\u7387"),
        h("div", { key: "b", className: "iwb-seg" }, resolutions.map(function(r) {
          return h("button", {
            key: r,
            type: "button",
            className: cx("iwb-seg-btn", resolution === r && "active"),
            "aria-pressed": resolution === r,
            onClick: function() {
              setResolution(r);
            }
          }, r);
        }))
      ]),
      h("div", { key: "cnt", className: "iwb-field" }, [
        h("span", { key: "l", className: "iwb-field-label" }, "\u5F20\u6570"),
        h("div", { key: "b", className: "iwb-seg" }, [1, 2, 3, 4].map(function(n) {
          return h("button", {
            key: n,
            type: "button",
            className: cx("iwb-seg-btn", count === n && "active"),
            "aria-pressed": count === n,
            onClick: function() {
              setCount(n);
            }
          }, String(n));
        }))
      ])
    ]),
    providerCap.supportsTransparent !== false ? h("button", {
      key: "trans",
      type: "button",
      className: cx("iwb-toggle", transparent && "active"),
      "aria-pressed": transparent,
      onClick: function() {
        setTransparent(function(v) {
          return !v;
        });
      }
    }, [
      h("span", { key: "c", className: "iwb-toggle-dot" }),
      "\u900F\u660E\u80CC\u666F\uFF08PNG\uFF0C\u539F\u751F RGBA\uFF09"
    ]) : null,
    count > perRequest && perRequest === 1 ? h("div", { key: "note", className: "iwb-note" }, providerLabel + " \u5355\u6B21 1 \u5F20\uFF0C\u5C06\u5206 " + count + " \u6B21\u72EC\u7ACB\u8BF7\u6C42") : null
  ]);
  const editKindControl = modeId === "edit" || modeId === "style" ? h("div", { key: "edit-kind", className: "iwb-edit-kind" }, [
    h("button", {
      key: "e",
      type: "button",
      className: cx("iwb-edit-kind-btn", props.editKind === "edit" && "active"),
      onClick: function() {
        if (props.onEditKind) props.onEditKind("edit");
      }
    }, "\u5C40\u90E8\u4FEE\u6539"),
    h("button", {
      key: "s",
      type: "button",
      className: cx("iwb-edit-kind-btn", props.editKind === "style" && "active"),
      onClick: function() {
        if (props.onEditKind) props.onEditKind("style");
      }
    }, "\u98CE\u683C\u91CD\u7ED8")
  ]) : null;
  const templateNode = h("details", { key: "templates", className: "iwb-templates" }, [
    h("summary", { key: "s" }, [
      "\u63D0\u793A\u8BCD\u6A21\u677F",
      h("span", { key: "c", className: "iwb-preview-len" }, templates.length ? templates.length + " \u4E2A" : "\u6682\u65E0")
    ]),
    h("div", { key: "b", className: "iwb-templates-body" }, [
      h("button", {
        key: "save",
        type: "button",
        className: "iwb-btn tiny",
        onClick: function() {
          if (props.onSaveTemplate) props.onSaveTemplate();
        }
      }, "\uFF0B \u4FDD\u5B58\u5F53\u524D\u63D0\u793A\u8BCD"),
      templates.length === 0 ? h("div", { key: "empty", className: "iwb-foot-hint" }, "\u628A\u5E38\u7528\u63D0\u793A\u8BCD\u4FDD\u5B58\u4E3A\u6A21\u677F\uFF0C\u4E0B\u6B21\u70B9\u51FB\u5373\u53EF\u5957\u7528\u3002") : h("div", { key: "list", className: "iwb-template-list" }, templates.map(function(t) {
        const armed = tplDelete === t.id;
        return h("div", { key: t.id, className: "iwb-template-row" }, [
          h("button", {
            key: "fav",
            type: "button",
            className: cx("iwb-role-star", t.favorite && "on"),
            title: t.favorite ? "\u53D6\u6D88\u6536\u85CF\u6A21\u677F" : "\u6536\u85CF\u6A21\u677F",
            "aria-label": t.favorite ? "\u53D6\u6D88\u6536\u85CF\u6A21\u677F" : "\u6536\u85CF\u6A21\u677F",
            onClick: function(ev) {
              ev.stopPropagation();
              if (props.onToggleTemplateFavorite) props.onToggleTemplateFavorite(t);
            }
          }, t.favorite ? "\u2605" : "\u2606"),
          h("div", {
            key: "main",
            role: "button",
            tabIndex: 0,
            className: "iwb-template-main",
            title: t.prompt || "",
            onClick: function() {
              if (props.onApplyTemplate) props.onApplyTemplate(t);
            },
            onKeyDown: function(ev) {
              if (ev.target !== ev.currentTarget) return;
              if (ev.key === "Enter" || ev.key === " ") {
                ev.preventDefault();
                if (props.onApplyTemplate) props.onApplyTemplate(t);
              }
            }
          }, [
            h("div", { key: "n", className: "iwb-template-name" }, t.name || "\u672A\u547D\u540D\u6A21\u677F"),
            h("div", { key: "m", className: "iwb-template-meta" }, [t.mode || "free", t.aspect || "", t.resolution || ""].filter(Boolean).join(" \xB7 "))
          ]),
          h("button", {
            key: "del",
            type: "button",
            className: cx("iwb-btn tiny", armed && "danger"),
            title: armed ? "\u518D\u6B21\u70B9\u51FB\u786E\u8BA4\u5220\u9664" : "\u5220\u9664\u6A21\u677F",
            onClick: function() {
              if (!armed) {
                setTplDelete(t.id);
                return;
              }
              setTplDelete("");
              if (props.onDeleteTemplate) props.onDeleteTemplate(t);
            }
          }, armed ? "\u786E\u8BA4" : "\xD7")
        ]);
      }))
    ])
  ]);
  const ASSIST_GOALS = [
    ["\u66F4\u5177\u4F53", "\u66F4\u5177\u4F53\uFF0C\u8865\u8DB3\u4E3B\u4F53\u3001\u52A8\u4F5C\u3001\u573A\u666F\u3001\u5149\u7EBF\u4E0E\u6750\u8D28\u7EC6\u8282"],
    ["\u66F4\u6709\u7535\u5F71\u611F", "\u66F4\u6709\u7535\u5F71\u611F\u4E0E\u955C\u5934\u8BED\u8A00\uFF0C\u4FDD\u6301\u539F\u610F"],
    ["\u66F4\u7B80\u6D01", "\u66F4\u7B80\u6D01\uFF0C\u53BB\u6389\u5197\u4F59\u5F62\u5BB9\u8BCD\uFF0C\u4FDD\u7559\u5173\u952E\u8BBE\u5B9A"],
    ["\u8865\u5168\u7EC6\u8282", "\u8865\u5168\u7F3A\u5931\u7684\u753B\u9762\u7EC6\u8282\uFF0C\u4F7F\u63CF\u8FF0\u53EF\u76F4\u63A5\u7528\u4E8E\u751F\u6210"]
  ];
  const CHAT_QUICK_ACTIONS = [
    ["3 \u4E2A\u753B\u9762\u65B9\u5411", "\u8BF7\u7ED3\u5408\u5F53\u524D\u521B\u4F5C\u4E0A\u4E0B\u6587\uFF0C\u7ED9\u6211 3 \u4E2A\u6709\u660E\u663E\u5DEE\u5F02\u7684\u753B\u9762\u65B9\u6848\uFF1B\u6BCF\u4E2A\u5199\u6E05\u4E3B\u4F53\u4E0E\u573A\u666F\u3001\u52A8\u4F5C\u6784\u56FE\u3001\u5149\u7EBF\u6C1B\u56F4\uFF0C\u4EE5\u53CA\u9002\u5408\u5F53\u524D\u6A21\u5F0F\u7684\u539F\u56E0\u3002"],
    ["\u63A8\u8350\u753B\u98CE", "\u6839\u636E\u5F53\u524D\u753B\u9762\u63CF\u8FF0\u548C\u53C2\u8003\u56FE\uFF0C\u4ECE\u53EF\u7528\u753B\u98CE\u9884\u8BBE\u91CC\u63A8\u8350 2\u20133 \u4E2A\u6700\u5408\u9002\u7684\uFF0C\u5E76\u8BF4\u660E\u5DEE\u5F02\u548C\u5BF9\u5E94\u7684 style \u503C\u3002"],
    ["\u8BCA\u65AD\u63D0\u793A\u8BCD", "\u8BF7\u68C0\u67E5\u6211\u5F53\u524D\u7684\u63D0\u793A\u8BCD\uFF0C\u6307\u51FA\u7F3A\u5C11\u7684\u5173\u952E\u753B\u9762\u4FE1\u606F\uFF0C\u5E76\u7ED9\u51FA\u4E00\u7248\u8865\u5168\u540E\u7684\u63D0\u793A\u8BCD\u3002"],
    ["\u955C\u5934\u4E0E\u6784\u56FE", "\u9488\u5BF9\u5F53\u524D\u753B\u9762\uFF0C\u7ED9\u6211 2\u20133 \u4E2A\u66F4\u6709\u753B\u9762\u611F\u7684\u955C\u5934\u666F\u522B\u3001\u673A\u4F4D\u548C\u6784\u56FE\u5EFA\u8BAE\u3002"]
  ];
  const assistNode = assistState ? h("div", { key: "assist", className: cx("iwb-assist-panel", assistState.error && "error") }, [
    h("div", { key: "head", className: "iwb-assist-head" }, [
      h("span", { key: "t", className: "iwb-assist-title" }, [
        h(Icon, { key: "i", name: "sparkles", size: 12 }),
        "AI \u63D0\u793A\u8BCD\u5EFA\u8BAE"
      ]),
      assistState.busy ? h("span", { key: "m", className: "iwb-assist-model" }, "\u601D\u8003\u4E2D\u2026") : assistState.model ? h("span", { key: "m", className: "iwb-assist-model", title: assistState.model }, assistState.model) : null,
      h("button", {
        key: "x",
        type: "button",
        className: "iwb-icon-btn tiny iwb-assist-close",
        "aria-label": "\u5173\u95ED AI \u5EFA\u8BAE",
        title: "\u8FD4\u56DE\u7F16\u8F91",
        onClick: closeAssist
      }, h(Icon, { name: "x", size: 12 }))
    ]),
    assistState.busy ? h("div", { key: "loading", className: "iwb-assist-loading" }, [
      h("span", { key: "s", className: "iwb-spinner" }),
      "\u6B63\u5728\u7ED3\u5408\u6A21\u5F0F\u4E0E\u53C2\u8003\u7D20\u6750\u6DA6\u8272\u2026"
    ]) : assistState.error ? h("div", { key: "body", className: "iwb-assist-body" }, [
      h("div", { key: "err", className: "iwb-assist-error" }, assistState.error),
      h("div", { key: "actions", className: "iwb-assist-actions" }, [
        h("button", { key: "retry", type: "button", className: "iwb-btn tiny primary", onClick: function() {
          runAssist(assistState.iteration || 0, assistState.goal || "");
        } }, "\u91CD\u8BD5"),
        h("button", { key: "back", type: "button", className: "iwb-btn tiny", onClick: closeAssist }, "\u8FD4\u56DE\u7F16\u8F91")
      ])
    ]) : h("div", { key: "body", className: "iwb-assist-body" }, [
      h("div", { key: "text", className: "iwb-assist-prompt" }, assistState.prompt),
      assistState.notes ? h("div", { key: "notes", className: "iwb-assist-notes" }, assistState.notes) : null,
      h("div", { key: "goals", className: "iwb-assist-goals" }, ASSIST_GOALS.map(function(g) {
        return h("button", {
          key: g[0],
          type: "button",
          className: cx("iwb-chip iwb-assist-goal", assistState.goal === g[1] && "active"),
          disabled: assistBusy,
          title: "\u6309\u8FD9\u4E2A\u65B9\u5411\u91CD\u65B0\u4F18\u5316",
          onClick: function() {
            runAssist((assistState.iteration || 0) + 1, g[1]);
          }
        }, g[0]);
      })),
      h("div", { key: "actions", className: "iwb-assist-actions" }, [
        h("button", { key: "replace", type: "button", className: "iwb-btn tiny primary", onClick: function() {
          applyAssist("replace");
        } }, "\u66FF\u6362\u63D0\u793A\u8BCD"),
        h("button", { key: "append", type: "button", className: "iwb-btn tiny", onClick: function() {
          applyAssist("append");
        } }, "\u8FFD\u52A0\u5230\u672B\u5C3E"),
        h("button", { key: "again", type: "button", className: "iwb-btn tiny", onClick: function() {
          runAssist((assistState.iteration || 0) + 1, assistState.goal || "");
        } }, "\u6362\u4E00\u7248")
      ])
    ])
  ]) : null;
  const chatNode = chatState ? h("div", { key: "chat", className: "iwb-assist-panel iwb-chat-panel" }, [
    h("div", { key: "head", className: "iwb-assist-head" }, [
      h("span", { key: "t", className: "iwb-assist-title" }, [
        h(Icon, { key: "i", name: "chat", size: 12 }),
        "AI \u521B\u4F5C\u52A9\u624B"
      ]),
      chatState.busy ? h("span", { key: "m", className: "iwb-assist-model" }, "\u601D\u8003\u4E2D\u2026") : chatState.model ? h("span", { key: "m", className: "iwb-assist-model", title: chatState.model }, chatState.model) : null,
      h("button", {
        key: "x",
        type: "button",
        className: "iwb-icon-btn tiny iwb-assist-close",
        "aria-label": "\u5173\u95ED AI \u521B\u4F5C\u52A9\u624B",
        title: "\u8FD4\u56DE\u7F16\u8F91",
        onClick: closeChat
      }, h(Icon, { name: "x", size: 12 }))
    ]),
    h("div", { key: "chips", className: "iwb-chat-chips" }, CHAT_QUICK_ACTIONS.map(function(x) {
      return h("button", {
        key: x[0],
        type: "button",
        className: "iwb-chip iwb-chat-chip",
        disabled: chatBusy,
        onClick: function() {
          sendChat(x[1]);
        }
      }, x[0]);
    })),
    h(
      "div",
      { key: "messages", className: "iwb-chat-messages" },
      chatState.messages && chatState.messages.length ? chatState.messages.map(function(msg, i) {
        const isUser = msg.role === "user";
        return h("div", { key: i, className: cx("iwb-chat-msg", isUser ? "user" : "assistant") }, [
          h("div", { key: "role", className: "iwb-chat-role" }, isUser ? "\u4F60" : "\u521B\u4F5C\u52A9\u624B"),
          h("div", { key: "content", className: "iwb-chat-content" }, msg.content),
          !isUser ? h("div", { key: "acts", className: "iwb-chat-msg-actions" }, [
            h("button", {
              key: "use",
              type: "button",
              className: "iwb-btn tiny",
              title: "\u628A\u8FD9\u6761\u56DE\u590D\u586B\u5165\u63D0\u793A\u8BCD\u540E\u7EE7\u7EED\u7F16\u8F91",
              onClick: function() {
                useChatReply(msg.content);
              }
            }, "\u586B\u5165\u63D0\u793A\u8BCD")
          ]) : null
        ]);
      }) : h("div", { key: "empty", className: "iwb-chat-empty" }, [
        h(Icon, { key: "i", name: "sparkles", size: 18 }),
        h("div", { key: "a" }, "\u8BA9 DSH \u5BF9\u8BDD\u6A21\u578B\u4E00\u8D77\u60F3"),
        h("div", { key: "b" }, "\u4F1A\u7ED3\u5408\u5F53\u524D\u6A21\u5F0F\u3001\u63D0\u793A\u8BCD\u3001\u753B\u98CE\u4E0E\u53C2\u8003\u56FE\u56DE\u7B54\uFF0C\u53EF\u95EE\u7075\u611F\u3001\u65B9\u6848\u5BF9\u6BD4\u3001\u98CE\u683C\u63A8\u8350\u6216\u63D0\u793A\u8BCD\u8BCA\u65AD\u3002")
      ])
    ),
    chatState.busy ? h("div", { key: "thinking", className: "iwb-chat-thinking" }, [h("span", { key: "s", className: "iwb-spinner" }), "\u6B63\u5728\u601D\u8003\u2026"]) : null,
    chatState.error ? h("div", { key: "err", className: "iwb-assist-error iwb-chat-error" }, chatState.error) : null,
    h("div", { key: "compose", className: "iwb-chat-compose" }, [
      h("textarea", {
        key: "ta",
        className: "iwb-textarea iwb-chat-input",
        rows: 2,
        value: chatState.input || "",
        placeholder: "\u95EE\u7075\u611F\u3001\u6BD4\u65B9\u6848\u3001\u63A8\u8350\u753B\u98CE\u3001\u68C0\u67E5\u63D0\u793A\u8BCD\u2026\uFF08Enter \u53D1\u9001\uFF0CShift+Enter \u6362\u884C\uFF09",
        "aria-label": "AI \u521B\u4F5C\u52A9\u624B\u8F93\u5165",
        onChange: function(e) {
          setChatInput(e.target.value);
        },
        onKeyDown: function(e) {
          if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
            e.preventDefault();
            sendChat();
          }
        }
      }),
      h("button", {
        key: "send",
        type: "button",
        className: "iwb-btn primary small iwb-chat-send",
        disabled: chatBusy || !String(chatState.input || "").trim(),
        onClick: function() {
          sendChat();
        }
      }, chatBusy ? "\u601D\u8003\u4E2D\u2026" : "\u53D1\u9001")
    ])
  ]) : null;
  const previewNode = composition && composition.fullPrompt ? h("details", { key: "preview", className: "iwb-preview-box" }, [
    h("summary", { key: "s" }, [
      "\u5B8C\u6574\u63D0\u793A\u8BCD\u9884\u89C8",
      h("span", { key: "len", className: "iwb-preview-len" }, (composition.promptChars || 0) + " / " + (composition.maxChars || 300) + " \u5B57" + (composition.compacted ? " \xB7 \u5DF2\u538B\u7F29" : ""))
    ]),
    h("pre", { key: "p", className: "iwb-prompt-pre" }, composition.fullPrompt),
    composition.compacted ? h("div", { key: "api", className: "iwb-preview-sub" }, "\u5B9E\u9645\u53D1\u9001\uFF08\u7CBE\u7B80\uFF09\uFF1A") : null,
    composition.compacted ? h("pre", { key: "api2", className: "iwb-prompt-pre" }, composition.apiPrompt) : null
  ]) : composeLoading ? h("div", { key: "cl", className: "iwb-note" }, "\u7EC4\u88C5\u63D0\u793A\u8BCD\u4E2D\u2026") : null;
  const assistantNode = chatState ? chatNode : assistState ? assistNode : null;
  const projectRow = h("div", { key: "project", className: "iwb-project-row" }, [
    h("span", { key: "l", className: "iwb-project-row-label" }, "\u9879\u76EE"),
    h("select", {
      key: "s",
      className: "iwb-input iwb-project-select",
      value: project ? project.id : "",
      "aria-label": "\u5F53\u524D\u521B\u4F5C\u9879\u76EE",
      onChange: function(e) {
        if (props.onSelectProject) props.onSelectProject(e.target.value);
      }
    }, [
      h("option", { key: "", value: "" }, "\u4E0D\u5173\u8054\u9879\u76EE")
    ].concat(projects.map(function(p) {
      return h("option", { key: p.id, value: p.id }, p.name || "\u672A\u547D\u540D\u9879\u76EE");
    }))),
    h("button", {
      key: "m",
      type: "button",
      className: "iwb-btn tiny",
      title: "\u7BA1\u7406\u521B\u4F5C\u9879\u76EE\u4E0E Style Bible / \u5206\u955C",
      onClick: function() {
        if (props.onOpenProjectManager) props.onOpenProjectManager();
      }
    }, project ? "Style Bible" : "\u9879\u76EE")
  ]);
  return h("aside", { className: "iwb-right" }, [
    h("div", { key: "head", className: "iwb-section-head" }, [
      h("span", { key: "t", className: "iwb-section-title" }, "\u63D0\u793A\u8BCD\u4E0E\u751F\u6210"),
      h("span", { key: "s", className: "iwb-section-sub" }, providerLabel)
    ]),
    projectRow,
    assistantNode || h("div", { key: "form", className: "iwb-prompt-form" }, [
      editKindControl,
      h("section", { key: "content", className: "iwb-prompt-section iwb-prompt-content" }, [
        h("div", { key: "pl", className: "iwb-field iwb-prompt-field" }, [
          h("div", { key: "head", className: "iwb-field-head" }, [
            h("label", { key: "l", className: "iwb-field-label", htmlFor: "iwb-prompt-textarea" }, modeDef.promptLabel || "\u753B\u9762\u63CF\u8FF0"),
            h("div", { key: "acts", className: "iwb-prompt-head-actions" }, [
              h("button", {
                key: "assist",
                type: "button",
                className: cx("iwb-assist-trigger", prompt.trim() && "has-text", assistBusy && "busy"),
                disabled: !assistInfo.available || assistBusy || busy,
                "aria-busy": assistBusy,
                title: assistInfo.available ? "\u7528 DSH \u5F53\u524D\u5BF9\u8BDD\u6A21\u578B" + (assistInfo.model ? "\uFF08" + assistInfo.model + "\uFF09" : "") + "\u4F18\u5316\u63D0\u793A\u8BCD" : "DSH \u5C1A\u672A\u914D\u7F6E\u53EF\u7528\u5BF9\u8BDD\u6A21\u578B\uFF0C\u8BF7\u5148\u5728 DSH \u8BBE\u7F6E\u4E2D\u9009\u62E9\u6A21\u578B",
                onClick: function() {
                  runAssist(0);
                }
              }, [
                h(Icon, { key: "i", name: "sparkles", size: 12 }),
                assistBusy ? "AI \u601D\u8003\u4E2D\u2026" : prompt.trim() ? "AI \u4F18\u5316" : "AI \u5E2E\u5199"
              ]),
              h("button", {
                key: "chat",
                type: "button",
                className: cx("iwb-assist-trigger iwb-chat-trigger", chatBusy && "busy"),
                disabled: !assistInfo.available || busy,
                title: assistInfo.available ? "\u7528 DSH \u5F53\u524D\u5BF9\u8BDD\u6A21\u578B\u505A\u7075\u611F\u95EE\u7B54\u3001\u65B9\u6848\u5BF9\u6BD4\u3001\u98CE\u683C\u63A8\u8350\u4E0E\u63D0\u793A\u8BCD\u8BCA\u65AD" : "DSH \u5C1A\u672A\u914D\u7F6E\u53EF\u7528\u5BF9\u8BDD\u6A21\u578B\uFF0C\u8BF7\u5148\u5728 DSH \u8BBE\u7F6E\u4E2D\u9009\u62E9\u6A21\u578B",
                onClick: openChat
              }, [
                h(Icon, { key: "i", name: "chat", size: 12 }),
                "\u7075\u611F\u95EE\u7B54"
              ]),
              h("button", {
                key: "pref",
                type: "button",
                className: "iwb-assist-trigger iwb-pref-trigger",
                title: "\u8BB0\u4F4F\u8FD9\u6B21\u8C03\u6574 / \u7F16\u8F91\u5168\u5C40\u521B\u4F5C\u504F\u597D\uFF08\u9ED8\u8BA4\u753B\u98CE\u3001\u907F\u514D\u5143\u7D20\u3001\u5149\u7EBF\u3001\u8272\u5F69\u3001\u8D1F\u9762\u53CD\u9988\uFF09",
                onClick: function() {
                  if (props.onOpenPreferences) props.onOpenPreferences();
                }
              }, [
                h(Icon, { key: "i", name: "gear", size: 12 }),
                "\u8BB0\u4F4F\u504F\u597D"
              ])
            ])
          ]),
          h("textarea", {
            key: "ta",
            id: "iwb-prompt-textarea",
            className: "iwb-textarea",
            rows: simple ? 4 : 7,
            value: prompt,
            placeholder: simple ? "\u63CF\u8FF0\u60F3\u6539\u52A8\u7684\u90E8\u5206\u6216\u753B\u9762\u8981\u6C42\u2026" : "\u63CF\u8FF0\u4F60\u60F3\u8981\u7684\u753B\u9762\uFF0C\u8D8A\u5177\u4F53\u8D8A\u597D\u2026",
            onChange: function(e) {
              setPrompt(e.target.value);
            }
          })
        ]),
        h("details", {
          key: "requirement",
          className: "iwb-req-details",
          onToggle: function(ev) {
            if (!ev.currentTarget.open) return;
            if (typeof ev.currentTarget.scrollIntoView === "function") {
              try {
                ev.currentTarget.scrollIntoView({ block: "nearest" });
              } catch (e) {
              }
            }
          }
        }, [
          h("summary", { key: "s", className: "iwb-req-summary", title: requirement || "\u672A\u9644\u52A0\u81EA\u52A8\u8981\u6C42" }, [
            h("span", { key: "l", className: "iwb-req-label" }, "\u81EA\u52A8\u8981\u6C42"),
            h("span", { key: "v", className: "iwb-req-value" }, requirement || "\u672A\u9644\u52A0")
          ]),
          h("div", { key: "b", className: "iwb-req-body" }, [
            h("textarea", {
              key: "ta",
              className: "iwb-textarea iwb-req-textarea",
              rows: 2,
              value: requirement,
              placeholder: "\u7559\u7A7A\u5219\u4E0D\u81EA\u52A8\u9644\u52A0\u8981\u6C42",
              onChange: function(e) {
                if (props.setRequirement) props.setRequirement(e.target.value);
              }
            }),
            h("div", { key: "row", className: "iwb-req-row" }, [
              h("span", { key: "h", className: "iwb-foot-hint" }, "\u4F1A\u4F5C\u4E3A\u300C\u8981\u6C42\u300D\u62FC\u8FDB\u5B8C\u6574\u63D0\u793A\u8BCD\uFF1B\u8FC7\u957F\u65F6\u81EA\u52A8\u538B\u7F29\u3002"),
              h("button", {
                key: "reset",
                type: "button",
                className: "iwb-link-btn",
                disabled: requirement === defaultRequirement,
                title: "\u6062\u590D\u5F53\u524D\u6A21\u5F0F\u7684\u9ED8\u8BA4\u8981\u6C42",
                onClick: function() {
                  if (props.onResetRequirement) props.onResetRequirement();
                }
              }, "\u6062\u590D\u9ED8\u8BA4")
            ])
          ])
        ]),
        templateNode
      ]),
      h("section", { key: "settings", className: "iwb-prompt-section iwb-prompt-settings" }, [
        h("div", { key: "head", className: "iwb-prompt-section-head" }, [
          h("span", { key: "t", className: "iwb-prompt-section-title" }, "\u751F\u6210\u8BBE\u7F6E"),
          h("span", { key: "s", className: "iwb-prompt-section-hint" }, simple ? resolution + " \xB7 " + count + " \u5F20" + (transparent ? " \xB7 \u900F\u660E\u80CC\u666F" : "") : "\u753B\u98CE / \u753B\u5E45 / \u5206\u8FA8\u7387 / \u5F20\u6570")
        ]),
        !simple || modeId === "style" ? styleControl : null,
        h("div", { key: "aspect", className: "iwb-field" }, [
          h("span", { key: "l", className: "iwb-field-label" }, "\u753B\u5E45"),
          h("div", { key: "g", className: cx("iwb-aspect-grid", simple && "compact") }, aspects.map(function(a) {
            const box = aspectBox(a);
            return h("button", {
              key: a,
              type: "button",
              className: cx("iwb-aspect-btn", aspect === a && "active"),
              "aria-pressed": aspect === a,
              title: a + " \xB7 " + (aspectLabels[a] || a),
              onClick: function() {
                setAspect(a);
              }
            }, [
              h(
                "span",
                { key: "sh", className: "iwb-aspect-shape-wrap" },
                h("span", { key: "s", className: "iwb-aspect-shape", style: { width: box.width + "px", height: box.height + "px" } })
              ),
              h("span", { key: "l", className: "iwb-aspect-label" }, a)
            ]);
          }))
        ]),
        simple ? h("details", { key: "advanced", className: "iwb-simple-advanced" }, [
          h("summary", { key: "s" }, "\u66F4\u591A\u8BBE\u7F6E \xB7 " + resolution + " \xB7 " + count + " \u5F20" + (transparent ? " \xB7 \u900F\u660E\u80CC\u666F" : "")),
          h("div", { key: "body", className: "iwb-simple-advanced-body" }, [
            modeDef.showStyles && modeId !== "style" ? styleControl : null,
            optionsNode,
            previewNode
          ])
        ]) : [optionsNode, previewNode]
      ])
    ]),
    assistantNode ? null : h("div", { key: "footer", className: "iwb-prompt-footer" }, [
      errors.length > 0 && !busy ? h("div", { key: "err", className: "iwb-validation" }, errors.map(function(e, i) {
        return h("div", { key: i }, "\xB7 " + e);
      })) : null,
      composeError ? h("div", { key: "cerr", className: "iwb-validation" }, composeError) : null,
      h("div", { key: "actions", className: "iwb-gen-actions" }, [
        h("button", {
          key: "fill",
          type: "button",
          className: "iwb-btn",
          disabled: busy,
          title: "\u628A\u5F53\u524D\u63D0\u793A\u8BCD\u4E0E\u53C2\u8003\u56FE\u5E26\u5165\u5BF9\u8BDD\u8F93\u5165\u6846\uFF08\u4F1A\u5207\u6362\u5230\u5BF9\u8BDD\u9762\u677F\uFF09",
          onClick: onFillChat
        }, "\u5E26\u5165\u5BF9\u8BDD"),
        h("button", {
          key: "go",
          type: "button",
          className: "iwb-btn primary big",
          disabled: busy || !ok,
          onClick: onGenerate
        }, busy ? [h("span", { key: "s", className: "iwb-spinner" }), "\u751F\u6210\u4E2D\u2026"] : modeDef.button || "\u5F00\u59CB\u751F\u6210"),
        busy && job && job.id ? h("button", { key: "cancel", type: "button", className: "iwb-btn danger", title: "\u53D6\u6D88\u5F53\u524D\u751F\u6210\u4EFB\u52A1", onClick: onCancel }, "\u53D6\u6D88") : null
      ]),
      busy && job ? h("div", { key: "job", className: "iwb-job-line" }, [
        h("span", { key: "sp", className: "iwb-spinner" }),
        h("span", { key: "st" }, job.stage || "\u751F\u6210\u4E2D\u2026")
      ]) : null,
      job && (job.status === "failed" || job.status === "cancelled") && job.error ? h("div", { key: "jerr", className: "iwb-validation" }, job.error) : null,
      simple ? null : h("div", { key: "hint", className: "iwb-foot-hint" }, "\u56FE\u7247\u751F\u6210\u53EF\u80FD\u9700\u8981\u51E0\u5341\u79D2\uFF1B\u7ED3\u679C\u4F1A\u4FDD\u5B58\u5230\u672C\u5730 outputs \u76EE\u5F55\u3002")
    ])
  ]);
}

// src/client/workbench/ResultsPanel.js
function HistoryCard(props) {
  const r = props.record;
  const onReuse = props.onReuse;
  const onFillChat = props.onFillChat;
  const onOpenImage = props.onOpenImage;
  const onFavorite = props.onFavorite;
  const onDelete = props.onDelete;
  const onReuseParams = props.onReuseParams;
  const onRetry = props.onRetry;
  const onDownload = props.onDownload;
  const onSaveAsset = props.onSaveAsset;
  const onUseAsRoleRef = props.onUseAsRoleRef;
  const onSetBaseline = props.onSetBaseline;
  const onCompare = props.onCompare;
  const onViewPrompt = props.onViewPrompt;
  const onReview = props.onReview;
  const onRetrySuggestion = props.onRetrySuggestion;
  const onAnalyzeReference = props.onAnalyzeReference;
  const compareSelected = !!props.compareSelected;
  const isBest = !!props.isBest;
  const busy = !!props.busy;
  const [deleteArmed, setDeleteArmed] = useState(false);
  const moreRef = useRef(null);
  const path = r.files && r.files[0] ? historyImagePath(r.id, 0) : "";
  const done = r.status === "done";
  const ok = done && path;
  const analyzeRef = { type: "history", historyId: r.id, index: 0, name: r.prompt || r.id, path };
  const usageLine = resultUsageText(r);
  const metaLine = [
    formatTime(r.updatedAt || r.createdAt),
    r.model ? " \xB7 " + r.model : "",
    r.resolution ? " \xB7 " + r.resolution : "",
    r.aspect ? " \xB7 " + r.aspect : ""
  ].join("");
  const roleGroups = roleUsageOfRecord(r);
  const roleUsage = roleUsageText(r);
  const review = r.review && typeof r.review === "object" ? r.review : null;
  const overall = review && Number.isFinite(Number(review.overall)) ? Number(review.overall) : null;
  const isProblem = overall !== null && overall < 70;
  const canRetrySuggestion = !!(review && review.suggestedPrompt && isProblem && onRetrySuggestion);
  function closeMore() {
    if (moreRef.current) moreRef.current.open = false;
  }
  function handleDeleteClick() {
    if (!deleteArmed) {
      setDeleteArmed(true);
      return;
    }
    setDeleteArmed(false);
    closeMore();
    if (onDelete) onDelete(r);
  }
  return h("div", { className: cx("iwb-result-card", r.favorite && "favorite", compareSelected && "compare-selected") }, [
    h(
      "div",
      { key: "media", className: "iwb-result-media" },
      ok ? h(Img, { path, alt: r.prompt || "\u751F\u6210\u7ED3\u679C", onClick: function() {
        onOpenImage(path, r.prompt || "", analyzeRef);
      } }) : h("div", { className: "iwb-result-fail" }, h(Icon, { name: ok ? "image" : "x", size: 20 }), h("span", null, r.status === "failed" ? "\u751F\u6210\u5931\u8D25" : r.status === "cancelled" ? "\u5DF2\u53D6\u6D88" : "\u65E0\u56FE\u7247"))
    ),
    h("div", { key: "body", className: "iwb-result-body" }, [
      h("div", { key: "top", className: "iwb-result-top" }, [
        h("button", {
          key: "prompt",
          type: "button",
          className: "iwb-result-prompt iwb-result-prompt-btn",
          title: (r.prompt || "") + " \xB7 \u70B9\u51FB\u67E5\u770B\u672C\u6B21\u6267\u884C\u7684\u5B8C\u6574\u63D0\u793A\u8BCD",
          onClick: function() {
            if (onViewPrompt) onViewPrompt(r);
          }
        }, r.prompt || "\uFF08\u65E0\u63D0\u793A\u8BCD\uFF09"),
        h("button", {
          key: "fav",
          type: "button",
          className: cx("iwb-result-fav", r.favorite && "on"),
          title: r.favorite ? "\u53D6\u6D88\u6536\u85CF" : "\u6536\u85CF\u8FD9\u6761\u8BB0\u5F55",
          onClick: function() {
            if (onFavorite) onFavorite(r);
          }
        }, r.favorite ? "\u2605" : "\u2606")
      ]),
      r.status !== "done" && r.error ? h("div", { key: "err", className: "iwb-result-error", title: r.error }, r.error) : null,
      h("div", { key: "meta", className: "iwb-result-meta", title: metaLine }, metaLine),
      usageLine ? h("div", { key: "usage", className: "iwb-result-usage", title: JSON.stringify(r.meta || {}).slice(0, 500) }, usageLine) : null,
      roleUsage ? h("div", { key: "roles", className: "iwb-result-roles", title: roleUsage }, roleUsage) : null,
      review ? h("button", {
        key: "review-line",
        type: "button",
        className: cx("iwb-result-review", Number(review.overall) >= 85 ? "good" : Number(review.overall) >= 70 ? "warn" : "bad"),
        title: "\u70B9\u51FB\u67E5\u770B AI \u8BC4\u56FE\u8BE6\u60C5",
        onClick: function() {
          if (onReview) onReview(r);
        }
      }, [
        isBest ? h("span", { key: "best", className: "iwb-pill ok iwb-result-badge" }, "\u6700\u4F73") : null,
        isProblem ? h("span", { key: "problem", className: "iwb-pill lock iwb-result-badge" }, "\u95EE\u9898\u56FE") : null,
        "AI \u8BC4\u56FE " + (review.overall ?? "-") + " \u5206" + (Array.isArray(review.issues) && review.issues.length ? " \xB7 " + review.issues.length + " \u4E2A\u95EE\u9898" : "")
      ]) : null,
      h("div", { key: "actions", className: "iwb-result-actions" }, done ? [
        h("button", { key: "reuse", type: "button", className: "iwb-btn tiny primary", onClick: function() {
          onReuse(r);
        } }, "\u7528\u4E8E\u4FEE\u6539"),
        h("button", { key: "review", type: "button", className: "iwb-btn tiny", title: "\u7528 DSH \u89C6\u89C9\u6A21\u578B\u8BC4\u5BA1\u8FD9\u5F20\u56FE", onClick: function() {
          if (onReview) onReview(r);
        } }, "AI \u8BC4\u56FE"),
        h("button", { key: "view", type: "button", className: "iwb-btn tiny", title: "\u67E5\u770B\u5927\u56FE", onClick: function() {
          onOpenImage(path, r.prompt || "", analyzeRef);
        } }, "\u5927\u56FE")
      ] : [
        h("button", {
          key: "retry",
          type: "button",
          className: "iwb-btn tiny primary",
          disabled: busy,
          title: "\u4F7F\u7528\u4FDD\u5B58\u7684\u539F\u59CB\u63D0\u793A\u8BCD\u4E0E\u53C2\u8003\u56FE\u6765\u6E90\u91CD\u65B0\u63D0\u4EA4\u751F\u6210",
          onClick: function() {
            if (onRetry) onRetry(r);
          }
        }, "\u91CD\u8BD5"),
        h("button", { key: "params", type: "button", className: "iwb-btn tiny", title: "\u628A\u63D0\u793A\u8BCD\u3001\u6A21\u5F0F\u3001\u753B\u5E45\u548C\u5206\u8FA8\u7387\u5E26\u56DE\u521B\u4F5C\u53F0", onClick: function() {
          if (onReuseParams) onReuseParams(r);
        } }, "\u590D\u7528\u53C2\u6570"),
        h("button", { key: "del", type: "button", className: cx("iwb-btn tiny", deleteArmed && "danger confirm"), onClick: handleDeleteClick }, deleteArmed ? "\u786E\u8BA4\u5220\u9664" : "\u5220\u9664")
      ]),
      done ? h("details", { key: "more", ref: moreRef, className: "iwb-result-more" }, [
        h("summary", { key: "s", className: "iwb-result-more-summary" }, "\u66F4\u591A\u64CD\u4F5C"),
        h("div", { key: "menu", className: "iwb-result-more-menu" }, [
          h("button", { key: "fill", type: "button", className: "iwb-btn tiny", title: "\u628A\u7ED3\u679C\u56FE\u4E0E\u63D0\u793A\u8BCD\u5E26\u5165\u5BF9\u8BDD\u8F93\u5165\u6846", onClick: function() {
            closeMore();
            onFillChat(r);
          } }, "\u5E26\u5165\u5BF9\u8BDD"),
          h("button", { key: "role-ref", type: "button", className: "iwb-btn tiny", title: "\u8BBE\u4E3A\u89D2\u8272\u5E93\u4E2D\u67D0\u4E2A\u89D2\u8272\u7684\u53C2\u8003\u56FE", onClick: function() {
            closeMore();
            if (onUseAsRoleRef) onUseAsRoleRef(r);
          } }, "\u89D2\u8272\u53C2\u8003"),
          roleGroups.length && onSetBaseline ? h("button", { key: "baseline", type: "button", className: "iwb-btn tiny", title: "\u628A\u8FD9\u5F20\u7ED3\u679C\u8BBE\u4E3A\u672C\u6B21\u6240\u7528\u89D2\u8272\u7684\u65B0\u57FA\u51C6 / \u4E3B\u53C2\u8003", onClick: function() {
            closeMore();
            onSetBaseline(r);
          } }, "\u8BBE\u4E3A\u57FA\u51C6") : null,
          canRetrySuggestion ? h("button", {
            key: "retry-suggest",
            type: "button",
            className: "iwb-btn tiny",
            title: "\u4F7F\u7528 AI \u8BC4\u56FE\u5EFA\u8BAE\u7684\u63D0\u793A\u8BCD\u91CD\u65B0\u751F\u6210 1 \u5F20\u56FE\u7247\uFF08\u4F1A\u5148\u5F39\u51FA\u786E\u8BA4\uFF09",
            onClick: function() {
              closeMore();
              onRetrySuggestion(r, review.suggestedPrompt);
            }
          }, "\u6309\u5EFA\u8BAE\u91CD\u8DD1") : null,
          onAnalyzeReference ? h("button", { key: "analyze", type: "button", className: "iwb-btn tiny", title: "\u7528 DSH \u89C6\u89C9\u6A21\u578B\u7406\u89E3\u8FD9\u5F20\u7ED3\u679C\u56FE", onClick: function() {
            closeMore();
            onAnalyzeReference(analyzeRef);
          } }, "AI \u7406\u89E3") : null,
          h("button", {
            key: "compare",
            type: "button",
            className: cx("iwb-btn tiny", compareSelected && "active"),
            title: compareSelected ? "\u53D6\u6D88\u5BF9\u6BD4\u9009\u62E9" : "\u9009\u62E9\u4E24\u6761\u7ED3\u679C\u8FDB\u884C A/B \u5BF9\u6BD4",
            onClick: function() {
              closeMore();
              if (onCompare) onCompare(r);
            }
          }, compareSelected ? "\u5DF2\u9009 A" : "\u5BF9\u6BD4"),
          h("button", { key: "params", type: "button", className: "iwb-btn tiny", title: "\u628A\u63D0\u793A\u8BCD\u3001\u6A21\u5F0F\u3001\u753B\u5E45\u548C\u5206\u8FA8\u7387\u5E26\u56DE\u521B\u4F5C\u53F0", onClick: function() {
            closeMore();
            if (onReuseParams) onReuseParams(r);
          } }, "\u590D\u7528\u53C2\u6570"),
          h("button", { key: "download", type: "button", className: "iwb-btn tiny", title: "\u4E0B\u8F7D\u539F\u56FE\u5230\u672C\u673A", onClick: function() {
            closeMore();
            if (onDownload) onDownload(r);
          } }, "\u4E0B\u8F7D"),
          h("button", { key: "asset", type: "button", className: "iwb-btn tiny", title: "\u4FDD\u5B58\u5230\u672C\u5730\u7D20\u6750\u5E93", onClick: function() {
            closeMore();
            if (onSaveAsset) onSaveAsset(r);
          } }, "\u5B58\u7D20\u6750"),
          h("button", { key: "del", type: "button", className: cx("iwb-btn tiny danger", deleteArmed && "confirm"), onClick: handleDeleteClick }, deleteArmed ? "\u786E\u8BA4\u5220\u9664" : "\u5220\u9664")
        ])
      ]) : null
    ])
  ]);
}
var HistoryCardMemo = React.memo(HistoryCard);
function ResultsPanel(props) {
  const history = props.history;
  const job = props.job;
  const onReuse = props.onReuse;
  const onFillChat = props.onFillChat;
  const onOpenImage = props.onOpenImage;
  const onFavorite = props.onFavorite;
  const onDelete = props.onDelete;
  const onReuseParams = props.onReuseParams;
  const onRetry = props.onRetry;
  const onDownload = props.onDownload;
  const onSaveAsset = props.onSaveAsset;
  const onUseAsRoleRef = props.onUseAsRoleRef;
  const onSetBaseline = props.onSetBaseline;
  const onCompare = props.onCompare;
  const onViewPrompt = props.onViewPrompt;
  const onReview = props.onReview;
  const onRetrySuggestion = props.onRetrySuggestion;
  const onBatchReview = props.onBatchReview;
  const compareAId = props.compareAId || "";
  const busy = !!props.busy;
  const refresh = props.onRefresh;
  const loading = props.loading;
  const onLoadMore = props.onLoadMore;
  const hasMore = !!props.hasMore;
  const loadingMore = !!props.loadingMore;
  const total = props.total || 0;
  const query = props.query || "";
  const favoriteOnly = !!props.favoriteOnly;
  const activeItems = job && job.status === "running" && job.items ? job.items : [];
  const list = useMemo(function() {
    return (history || []).filter(function(r) {
      return r && r.id && ["done", "failed", "cancelled"].indexOf(r.status) >= 0;
    });
  }, [history]);
  const bestId = useMemo(function() {
    const reviewed = list.filter(function(r) {
      return r.review && Number.isFinite(Number(r.review.overall));
    });
    if (reviewed.length < 2) return "";
    const best = reviewed.reduce(function(acc, r) {
      return Number(r.review.overall) > Number(acc.review.overall) ? r : acc;
    }, reviewed[0]);
    return best ? best.id : "";
  }, [list]);
  return h("section", { className: "iwb-results" }, [
    h("div", { key: "bar", className: "iwb-results-bar" }, [
      h("div", { key: "l", className: "iwb-row iwb-results-title" }, [
        h("span", { key: "t", className: "iwb-section-title" }, "\u751F\u6210\u7ED3\u679C"),
        h("span", { key: "c", className: "iwb-section-sub" }, list.length ? "\u6700\u8FD1 " + list.length + " \u6761" + (total ? " / \u5171 " + total + " \u6761" : "") : "")
      ]),
      h("div", { key: "tools", className: "iwb-history-tools" }, [
        h(SearchInput, {
          key: "q",
          className: "iwb-history-search",
          value: query,
          placeholder: "\u641C\u7D22\u5386\u53F2\u63D0\u793A\u8BCD / \u6A21\u578B / \u9519\u8BEF",
          onChange: function(e) {
            if (props.onQueryChange) props.onQueryChange(e.target.value);
          },
          onClear: function() {
            if (props.onQueryChange) props.onQueryChange("");
          }
        }),
        h("button", {
          key: "fav",
          type: "button",
          className: cx("iwb-chip", favoriteOnly && "active"),
          "aria-pressed": favoriteOnly,
          title: "\u53EA\u663E\u793A\u6536\u85CF\u7684\u751F\u6210\u8BB0\u5F55",
          onClick: function() {
            if (props.onFavoriteOnlyChange) props.onFavoriteOnlyChange(!favoriteOnly);
          }
        }, [h("span", { key: "i", className: "iwb-hico" }, h(Icon, { name: "star", size: 12 })), "\u4EC5\u6536\u85CF"]),
        h("button", { key: "r", type: "button", className: "iwb-btn tiny iwb-results-refresh", onClick: refresh, disabled: loading }, [
          h(Icon, { key: "i", name: "refresh", size: 12, className: loading ? "iwb-spinning" : void 0 }),
          "\u5237\u65B0"
        ]),
        onBatchReview ? h("button", {
          key: "batch-review",
          type: "button",
          className: "iwb-btn tiny",
          disabled: !list.some(function(r) {
            return r.status === "done";
          }),
          title: "\u6279\u91CF\u8BC4\u5BA1\u5F53\u524D\u5217\u8868\u91CC\u7684\u5B8C\u6210\u7ED3\u679C\uFF08\u5DF2\u6709\u8BC4\u56FE\u7684\u8BB0\u5F55\u4F1A\u8DF3\u8FC7\uFF09",
          onClick: function() {
            onBatchReview(list.filter(function(r) {
              return r.status === "done";
            }));
          }
        }, "\u6279\u91CF\u8BC4\u56FE") : null
      ])
    ]),
    activeItems.length > 0 ? h("div", { key: "live", className: "iwb-live-row" }, activeItems.map(function(it) {
      return h("div", { key: it.index, className: "iwb-live-card" }, [
        it.status === "done" && it.filePath ? h(Img, { key: "im", path: it.filePath, alt: "\u751F\u6210\u4E2D", onClick: function() {
          onOpenImage(it.filePath, "");
        } }) : h("div", { key: "ph", className: "iwb-live-ph" }, [
          it.status === "failed" || it.status === "cancelled" ? h(Icon, { key: "i", name: "x", size: 16 }) : h("span", { key: "s", className: "iwb-spinner" }),
          h("span", { key: "t" }, it.status === "queued" ? "\u6392\u961F\u4E2D" : it.status === "running" ? "\u751F\u6210\u4E2D" : it.status === "failed" ? "\u5931\u8D25" : "\u5DF2\u53D6\u6D88")
        ]),
        it.error ? h("div", { key: "e", className: "iwb-live-err" }, it.error) : null
      ]);
    })) : null,
    h(
      "div",
      { key: "list", className: "iwb-history-row" },
      loading && list.length === 0 ? h("div", { className: "iwb-empty" }, "\u8BFB\u53D6\u5386\u53F2\u2026") : list.length === 0 ? h("div", { className: "iwb-empty" }, query || favoriteOnly ? "\u6CA1\u6709\u5339\u914D\u7684\u751F\u6210\u8BB0\u5F55\u3002" : "\u8FD8\u6CA1\u6709\u751F\u6210\u8BB0\u5F55\uFF0C\u586B\u5199\u63CF\u8FF0\u540E\u751F\u6210\u7B2C\u4E00\u5F20\u56FE\u5427\u3002") : list.map(function(r) {
        return h(HistoryCardMemo, {
          key: r.id,
          record: r,
          onReuse,
          onFillChat,
          onOpenImage,
          onFavorite,
          onDelete,
          onReuseParams,
          onRetry,
          busy,
          onDownload,
          onSaveAsset,
          onUseAsRoleRef,
          onSetBaseline,
          onCompare,
          onViewPrompt,
          onReview,
          onRetrySuggestion,
          onAnalyzeReference: props.onAnalyzeReference,
          compareSelected: compareAId === r.id,
          isBest: bestId === r.id
        });
      })
    ),
    hasMore ? h("div", { key: "more", className: "iwb-history-more" }, [
      h("button", { key: "b", type: "button", className: "iwb-btn small", disabled: loadingMore, onClick: onLoadMore }, loadingMore ? "\u52A0\u8F7D\u4E2D\u2026" : "\u52A0\u8F7D\u66F4\u591A\u5386\u53F2")
    ]) : null
  ]);
}

// src/client/workbench/role-help.js
var ROLE_HELP = {
  overview: {
    title: "\u89D2\u8272\u8BE6\u60C5",
    body: [
      "\u5728\u8FD9\u91CC\u7EF4\u62A4\u89D2\u8272\u7684\u5916\u89C2\u8BBE\u5B9A\u3001\u53C2\u8003\u56FE\u548C\u751F\u6210\u8BB0\u5F55\u3002",
      "\u4FEE\u6539\u540E\u70B9\u5E95\u90E8\u300C\u4FDD\u5B58\u4FEE\u6539\u300D\u751F\u6210\u65B0\u7248\u672C\uFF1B\u9501\u5B9A\u72B6\u6001\u4F1A\u7981\u6B62\u7F16\u8F91\u3001\u53C2\u8003\u56FE\u53D8\u66F4\u3001\u751F\u6210\u4E0E\u56DE\u6EDA\u3002"
    ]
  },
  appearance: {
    title: "\u5916\u89C2\u63CF\u8FF0",
    body: [
      "\u53EA\u5199\u4EBA\u7269\u672C\u4F53\uFF1A\u53D1\u578B\u3001\u4E94\u5B98\u3001\u4F53\u578B\u3001\u6C14\u8D28\u548C\u6807\u5FD7\u914D\u9970\uFF1B\u670D\u88C5\u4EA4\u7ED9\u9ED8\u8BA4\u670D\u9970\u6216\u53C2\u8003\u56FE\u3002",
      "\u8FD9\u6BB5\u63CF\u8FF0\u4F1A\u5199\u5165\u540E\u7EED\u6240\u6709\u53C2\u8003\u56FE\u548C\u51FA\u6F14\u56FE\u7684\u63D0\u793A\u8BCD\uFF0C\u53EF\u7528\u4E0B\u65B9 AI \u8F85\u52A9\u8865\u5168\u3002"
    ]
  },
  assist: {
    title: "AI \u8F85\u52A9",
    body: [
      "\u300CAI \u8BC6\u522B\u53C2\u8003\u56FE\u300D\u8C03\u7528 DSH \u89C6\u89C9\u6A21\u578B\uFF0C\u4ECE\u53C2\u8003\u56FE\u63D0\u53D6\u5916\u89C2\u63CF\u8FF0\u548C\u89C6\u89C9\u951A\u70B9\u3002",
      "\u300CAI \u5E2E\u5199 / \u6DA6\u8272\u300D\u53EA\u6574\u7406\u5F53\u524D\u6587\u5B57\u5E76\u8865\u5168\u951A\u70B9\uFF0C\u4E0D\u9700\u8981\u56FE\u7247\u8F93\u5165\u3002",
      "\u9700\u8981\u5148\u5728 DSH \u4E2D\u9009\u62E9\u53EF\u7528\u5BF9\u8BDD\u6A21\u578B\uFF1B\u8BC6\u522B\u53C2\u8003\u56FE\u8FD8\u8981\u6C42\u6A21\u578B\u652F\u6301\u56FE\u7247\u8F93\u5165\u3002"
    ]
  },
  extra: {
    title: "\u8865\u5145\u8981\u6C42",
    body: [
      "\u4F1A\u8FFD\u52A0\u5230\u672C\u6B21\u89D2\u8272\u751F\u6210\u63D0\u793A\u8BCD\u672B\u5C3E\uFF0C\u4F8B\u5982\u8C03\u6574\u80CC\u666F\u3001\u670D\u88C5\u6216\u5149\u7EBF\u3002",
      "\u53EA\u5F71\u54CD\u672C\u6B21\u751F\u6210\uFF0C\u4E0D\u4F1A\u4FEE\u6539\u89D2\u8272\u8BBE\u5B9A\uFF1B\u7559\u7A7A\u5219\u53EA\u7528\u9ED8\u8BA4\u63D0\u793A\u8BCD\u3002"
    ]
  },
  references: {
    title: "\u53C2\u8003\u56FE",
    body: [
      "\u53C2\u8003\u56FE\u662F\u89D2\u8272\u7684\u89C6\u89C9\u4F9D\u636E\uFF1A\u57FA\u51C6\u56FE\u7528\u4E8E\u4E00\u81F4\u6027\u5BF9\u6BD4\u548C\u751F\u6210\u53C2\u8003\uFF0C\u5176\u4F59\u53C2\u8003\u56FE\u6309\u7C7B\u578B\u53C2\u4E0E\u667A\u80FD\u9009\u56FE\u3002",
      "\u4E0A\u4F20\u65F6\u9009\u62E9\u7684\u7C7B\u578B\u4F1A\u5F71\u54CD\u63D0\u793A\u8BCD\u7EA6\u675F\uFF1B\u89D2\u8272\u5E93\u5185\u751F\u6210\u5934\u50CF\u3001\u5168\u8EAB\u56FE\u3001\u8868\u60C5\u3001\u8F6C\u9762\u677F\u65F6\u4F1A\u8DF3\u8FC7\u8BBE\u5B9A\u56FE\uFF08\u8F6C\u9762\u677F / \u8868\u60C5\uFF09\uFF0C\u907F\u514D\u4E32\u56FE\u3002",
      "\u6700\u591A 10 \u5F20\uFF0C\u6BCF\u5F20\u4E0D\u8D85\u8FC7 30MB\uFF1B\u79FB\u9664\u53C2\u8003\u56FE\u53EA\u79FB\u9664\u5F15\u7528\uFF0C\u4E0D\u5220\u9664\u539F\u56FE\u6587\u4EF6\u3002"
    ]
  },
  generate: {
    title: "\u751F\u6210\u89D2\u8272\u53C2\u8003\u56FE",
    body: [
      "\u6309\u89D2\u8272\u8BBE\u5B9A\u751F\u6210\u5934\u50CF\u3001\u5168\u8EAB\u56FE\u30013\xD73 \u8868\u60C5\u6216\u8F6C\u9762\u677F\uFF0C\u5E76\u81EA\u52A8\u52A0\u5165\u53C2\u8003\u56FE\u3002",
      "\u300C\u8865\u5145\u8981\u6C42\u300D\u53EA\u8FFD\u52A0\u5230\u672C\u6B21\u751F\u6210\u63D0\u793A\u8BCD\u672B\u5C3E\uFF0C\u7559\u7A7A\u53EA\u7528\u9ED8\u8BA4\u63D0\u793A\u8BCD\u3002",
      "\u751F\u6210\u4F1A\u8C03\u7528\u5F53\u524D\u751F\u56FE\u6A21\u578B\u5E76\u8BA1\u8D39\uFF1B\u81EA\u52A8\u5E26\u5165\u975E\u8BBE\u5B9A\u56FE\u53C2\u8003\uFF0C\u8F6C\u9762\u677F / \u8868\u60C5\u4E0D\u4E92\u76F8\u6DF7\u5165\u3002"
    ]
  },
  details: {
    title: "\u89D2\u8272\u7EC6\u8282",
    body: [
      "\u7EC6\u5316\u89C6\u89C9\u951A\u70B9\uFF08\u8138\u578B / \u4E94\u5B98\u3001\u53D1\u578B\u3001\u773C\u775B\u3001\u4F53\u578B\u3001\u6807\u5FD7\u7279\u5F81\uFF09\uFF0C\u63D0\u9AD8\u8DE8\u56FE\u4E00\u81F4\u6027\u3002",
      "\u52FE\u9009\u300C\u5FC5\u987B\u4FDD\u6301\u7684\u7279\u5F81\u300D\u540E\uFF0C\u751F\u6210\u65F6\u4F1A\u5F3A\u5236\u4FDD\u6301\u8FD9\u4E9B\u7279\u5F81\uFF1B\u9ED8\u8BA4\u670D\u9970\u53EF\u5173\u8054\u672C\u5730\u7D20\u6750\u5E93\u3002",
      "\u4EBA\u8BBE\u53EA\u7528\u4E8E\u5BF9\u8BDD\u521B\u4F5C\u548C\u8BED\u6C14\u53C2\u8003\uFF0C\u4E0D\u4F1A\u53D1\u7ED9\u751F\u56FE\u6A21\u578B\u3002"
    ]
  },
  consistency: {
    title: "\u4E00\u81F4\u6027\u6D4B\u8BD5",
    body: [
      "\u6309\u573A\u666F\u751F\u6210\u6D4B\u8BD5\u56FE\u5E76\u8BC4\u5206\uFF0C\u5E2E\u52A9\u68C0\u67E5\u89D2\u8272\u662F\u5426\u8DD1\u504F\u3002",
      "\u53EF\u91CD\u8DD1\u5931\u8D25\u6216\u4F4E\u5206\u573A\u666F\uFF0C\u5E76\u628A\u6700\u4F73\u6D4B\u8BD5\u7ED3\u679C\u91C7\u7EB3\u4E3A\u65B0\u7684\u89D2\u8272\u57FA\u51C6\u3002"
    ]
  },
  versions: {
    title: "\u7248\u672C\u8BB0\u5F55",
    body: [
      "\u6BCF\u6B21\u4FDD\u5B58\u4F1A\u751F\u6210\u4E00\u4E2A\u7248\u672C\u5FEB\u7167\uFF0C\u53EF\u67E5\u770B\u5907\u6CE8\u3001\u5BF9\u6BD4\u5DEE\u5F02\u6216\u56DE\u6EDA\u5230\u65E7\u7248\u672C\u3002",
      "\u300C\u5F53\u524D\u7248\u672C\u300D\u662F\u6700\u8FD1\u4E00\u6B21\u4FDD\u5B58\u7684\u5185\u5BB9\u3002"
    ]
  },
  manage: {
    title: "\u7BA1\u7406\u4FE1\u606F",
    body: [
      "\u8BBE\u7F6E\u89D2\u8272\u72B6\u6001\u3001\u6807\u7B7E\u3001\u522B\u540D\u548C\u7248\u672C\u8BF4\u660E\u3002",
      "\u72B6\u6001\u6539\u4E3A\u300C\u5DF2\u9501\u5B9A\u300D\u5E76\u4FDD\u5B58\u540E\uFF0C\u4F1A\u7981\u6B62\u7F16\u8F91\u3001\u53C2\u8003\u56FE\u53D8\u66F4\u3001\u751F\u6210\u548C\u56DE\u6EDA\uFF1B\u9700\u8981\u4FEE\u6539\u65F6\u6539\u56DE\u300C\u53EF\u7528\u300D\u6216\u300C\u8349\u7A3F\u300D\u3002"
    ]
  },
  preview: {
    title: "\u5B9E\u9645\u89D2\u8272\u63D0\u793A\u8BCD\u9884\u89C8",
    body: [
      "\u6309\u5F53\u524D\u8868\u5355\u5B9E\u65F6\u751F\u6210\u5B9E\u9645\u53D1\u9001\u7ED9\u751F\u56FE\u6A21\u578B\u7684\u89D2\u8272\u56FA\u5B9A\u8BBE\u5B9A\u548C\u53C2\u8003\u8BF4\u660E\u3002",
      "\u5B57\u6570\u8D85\u8FC7\u4E0A\u9650\u65F6\u4F1A\u63D0\u793A\u88C1\u5207\uFF0C\u53EF\u636E\u6B64\u7CBE\u7B80\u5916\u89C2\u63CF\u8FF0\u548C\u89C6\u89C9\u951A\u70B9\u3002"
    ]
  },
  useRole: {
    title: "\u7528\u4E8E\u89D2\u8272\u51FA\u6F14",
    body: [
      "\u628A\u5F53\u524D\u89D2\u8272\u5E26\u5165\u300C\u56FE\u7247\u521B\u4F5C\u300D\u7684\u89D2\u8272\u51FA\u6F14\u6A21\u5F0F\uFF0C\u751F\u6210\u65F6\u4F1A\u5F15\u7528\u89D2\u8272\u8BBE\u5B9A\u548C\u53C2\u8003\u56FE\u3002",
      "\u9700\u8981\u81F3\u5C11\u4E00\u5F20\u53C2\u8003\u56FE\u3002"
    ]
  },
  createBasics: {
    title: "\u57FA\u7840\u8BBE\u5B9A",
    body: [
      "\u586B\u5199\u89D2\u8272\u540D\u79F0\u548C\u5916\u89C2\u63CF\u8FF0\uFF1B\u540D\u79F0\u4E0E\u5916\u89C2\u63CF\u8FF0\u4F1A\u5199\u5165\u540E\u7EED\u53C2\u8003\u56FE\u7684\u751F\u6210\u63D0\u793A\u8BCD\u3002",
      "\u53EF\u5148\u7528 AI \u8BC6\u522B\u53C2\u8003\u56FE\u6216\u5E2E\u5199\u8865\u5168\u8BBE\u5B9A\u3002"
    ]
  },
  createRefs: {
    title: "\u521B\u5EFA\u53C2\u8003\u56FE",
    body: [
      "\u53EF\u9009\uFF1A\u6700\u591A\u4E0A\u4F20 6 \u5F20\u89D2\u8272\u53C2\u8003\u56FE\uFF0C\u751F\u6210\u65F6\u4F1A\u5E26\u5165\u4EE5\u4FDD\u6301\u89D2\u8272\u4E00\u81F4\u3002",
      "\u4E3B\u53C2\u8003\u56FE\u7528\u4E8E\u540E\u7EED\u751F\u6210\u548C\u4E00\u81F4\u6027\u5BF9\u6BD4\uFF0C\u53EF\u5728\u5361\u7247\u4E0A\u5207\u6362\u3002"
    ]
  },
  createGenerate: {
    title: "\u521B\u5EFA\u540E\u751F\u6210",
    body: [
      "\u9009\u62E9\u521B\u5EFA\u89D2\u8272\u65F6\u540C\u6B65\u751F\u6210\u7684\u7B2C\u4E00\u5F20\u53C2\u8003\u56FE\uFF08\u9ED8\u8BA4\u8F6C\u9762\u677F\uFF09\u3002",
      "\u751F\u6210\u4F1A\u5E26\u5165\u5DF2\u4E0A\u4F20\u53C2\u8003\u56FE\u5E76\u8C03\u7528\u751F\u56FE\u6A21\u578B\u8BA1\u8D39\uFF1B\u4E5F\u53EF\u4EE5\u70B9\u5E95\u90E8\u300C\u4EC5\u521B\u5EFA\u300D\u5148\u53EA\u4FDD\u5B58\u8BBE\u5B9A\u3002"
    ]
  }
};
function roleHelpProps(key, fallbackTitle) {
  const item = ROLE_HELP[key];
  const title = item && item.title || fallbackTitle || "\u8BF4\u660E";
  return {
    label: "\u67E5\u770B\u300C" + title + "\u300D\u8BF4\u660E",
    title,
    body: item && item.body ? item.body : []
  };
}
function roleTip(key, fallbackTitle) {
  return h(HelpTip, Object.assign({ key: "help-tip" }, roleHelpProps(key, fallbackTitle)));
}
function roleSectionTitle(text, helpKey) {
  return h("span", { key: "title", className: "iwb-section-title-row" }, [
    h("span", { key: "t", className: "iwb-section-title" }, text),
    helpKey ? roleTip(helpKey, text) : null
  ]);
}
function roleCardTitle(text, helpKey) {
  return h("div", { key: "title", className: "iwb-role-create-card-title-row" }, [
    h("span", { key: "t", className: "iwb-role-create-card-title" }, text),
    helpKey ? roleTip(helpKey, text) : null
  ]);
}

// src/client/workbench/RoleWorkspaceFormViews.js
function renderPromptExtraField(v) {
  const { rolePromptExtra, setRolePromptExtra } = v;
  return h("div", { key: "prompt-extra", className: "iwb-field iwb-role-extra-field" }, [
    h("span", { key: "l", className: "iwb-field-label-row" }, [
      h("span", { key: "t", className: "iwb-field-label" }, "\u8865\u5145\u8981\u6C42\uFF08\u53EF\u9009\uFF09"),
      roleTip("extra", "\u8865\u5145\u8981\u6C42")
    ]),
    h("textarea", {
      key: "ta",
      className: "iwb-textarea iwb-role-extra-textarea",
      rows: 2,
      value: rolePromptExtra,
      "aria-label": "\u8865\u5145\u8981\u6C42\uFF08\u53EF\u9009\uFF09",
      placeholder: "\u4F8B\u5982\uFF1A\u80CC\u666F\u504F\u6696\u767D\uFF0C\u5916\u5957\u6539\u77ED\u6B3E\uFF0C\u4E0D\u8981\u6539\u53D8\u53D1\u578B",
      onChange: function(e) {
        setRolePromptExtra(e.target.value);
      }
    })
  ]);
}
function renderRoleAssistBar(v, opts) {
  const { assistInfo, creating, roleAssistBusy, roleAssistNote, runRoleAssist, selectedRole } = v;
  const options = opts || {};
  const info = assistInfo;
  const busy = !!roleAssistBusy;
  const locked = !creating && selectedRole && selectedRole.status === "\u5DF2\u9501\u5B9A";
  const hasRefs = !!options.hasRefs;
  const extractTitle = locked ? "\u89D2\u8272\u5DF2\u9501\u5B9A\uFF0C\u89E3\u9501\u540E\u624D\u80FD\u4F7F\u7528 AI \u4FEE\u6539\u8BBE\u5B9A" : !info.available ? "DSH \u5F53\u524D\u6CA1\u6709\u53EF\u7528\u7684\u5BF9\u8BDD\u6A21\u578B" : !info.visionAvailable ? info.visionReason || "\u5F53\u524D\u5BF9\u8BDD\u6A21\u578B\u4E0D\u652F\u6301\u56FE\u7247\u8F93\u5165\uFF0C\u8BF7\u5728 DSH \u5207\u6362\u5230\u652F\u6301\u89C6\u89C9\u7684\u6A21\u578B" : !hasRefs ? creating ? "\u5148\u4E0A\u4F20\u4E00\u5F20\u53C2\u8003\u56FE\uFF0CAI \u624D\u80FD\u8BC6\u522B" : "\u8FD9\u4E2A\u89D2\u8272\u8FD8\u6CA1\u6709\u53C2\u8003\u56FE\uFF0C\u5148\u4E0A\u4F20\u6216\u751F\u6210\u4E00\u5F20\u53C2\u8003\u56FE" : "\u7528 " + (info.model || "DSH \u5BF9\u8BDD\u6A21\u578B") + " \u4ECE\u53C2\u8003\u56FE\u63D0\u53D6\u5916\u89C2\u63CF\u8FF0\u4E0E\u89C6\u89C9\u951A\u70B9";
  const refineTitle = locked ? "\u89D2\u8272\u5DF2\u9501\u5B9A\uFF0C\u89E3\u9501\u540E\u624D\u80FD\u4F7F\u7528 AI \u4FEE\u6539\u8BBE\u5B9A" : !info.available ? "DSH \u5F53\u524D\u6CA1\u6709\u53EF\u7528\u7684\u5BF9\u8BDD\u6A21\u578B" : "\u7528 " + (info.model || "DSH \u5BF9\u8BDD\u6A21\u578B") + " \u6574\u7406\u5916\u89C2\u63CF\u8FF0\u3001\u8865\u5168\u89C6\u89C9\u951A\u70B9";
  const hint = roleAssistNote || (!info.available ? "DSH \u5F53\u524D\u6CA1\u6709\u53EF\u7528\u7684\u5BF9\u8BDD\u6A21\u578B\uFF0C\u8BF7\u5148\u5728 DSH \u4E2D\u9009\u62E9\u6216\u914D\u7F6E\u6A21\u578B\u3002" : !info.visionAvailable ? info.visionReason || "\u5F53\u524D\u6A21\u578B\u4E0D\u652F\u6301\u56FE\u7247\u8BC6\u522B\uFF0C\u53EF\u4F7F\u7528 AI \u5E2E\u5199 / \u6DA6\u8272\u3002" : "");
  return h("div", { key: "role-assist", className: "iwb-role-assist" }, [
    h("div", { key: "head", className: "iwb-role-assist-head" }, [
      h("span", { key: "t", className: "iwb-role-assist-title" }, "AI \u8F85\u52A9"),
      roleTip("assist", "AI \u8F85\u52A9")
    ]),
    h("div", { key: "acts", className: "iwb-role-assist-actions" }, [
      h("button", {
        key: "extract",
        type: "button",
        className: "iwb-btn tiny iwb-btn-soft",
        disabled: busy || locked || !info.available || !info.visionAvailable || !hasRefs,
        title: extractTitle,
        onClick: function() {
          runRoleAssist("extract");
        }
      }, roleAssistBusy === "extract" ? "\u8BC6\u522B\u53C2\u8003\u56FE\u4E2D\u2026" : "AI \u8BC6\u522B\u53C2\u8003\u56FE"),
      h("button", {
        key: "refine",
        type: "button",
        className: "iwb-btn tiny",
        disabled: busy || locked || !info.available,
        title: refineTitle,
        onClick: function() {
          runRoleAssist("refine");
        }
      }, roleAssistBusy === "refine" ? "\u6574\u7406\u4E2D\u2026" : "AI \u5E2E\u5199 / \u6DA6\u8272")
    ]),
    hint ? h("div", { key: "hint", className: cx("iwb-role-assist-hint", roleAssistNote && "ok") }, hint) : null
  ]);
}
function renderRoleDetailsNode(v) {
  const { draft, outfitEntries, toggleRoleLock, updateDraft } = v;
  const locks = normalizeLocksClient(draft.locks);
  return h("div", { key: "role-details", className: "iwb-role-details-body" }, [
    h(
      Field,
      { key: "locks", label: "\u5FC5\u987B\u4FDD\u6301\u7684\u7279\u5F81", hint: "\u52FE\u9009\u540E\u4F1A\u4F5C\u4E3A\u5FC5\u987B\u4FDD\u6301\u7684\u89C6\u89C9\u951A\u70B9\uFF1B\u53D6\u6D88\u53EF\u8BA9\u8BE5\u7279\u5F81\u968F\u573A\u666F\u53D8\u5316" },
      h("div", { key: "chips", className: "iwb-role-lock-grid" }, ROLE_LOCK_FIELDS.map(function(f) {
        const on = locks.indexOf(f[0]) >= 0;
        return h("button", {
          key: f[0],
          type: "button",
          className: cx("iwb-role-lock-chip", on && "on"),
          "aria-pressed": on,
          onClick: function() {
            toggleRoleLock(f[0]);
          }
        }, [
          on ? h(Icon, { key: "i", name: "check", size: 11 }) : null,
          h("span", { key: "t" }, f[1])
        ]);
      }))
    ),
    h("div", { key: "anchors", className: "iwb-role-anchor-grid" }, ROLE_LOCK_FIELDS.filter(function(f) {
      return f[0] !== "outfit";
    }).map(function(f) {
      const key = f[0];
      return h(
        Field,
        { key, label: f[1] },
        h("input", {
          type: "text",
          className: "iwb-input",
          value: draft[key] || "",
          placeholder: f[2],
          onChange: function(e) {
            updateDraft(key, e.target.value);
          }
        })
      );
    })),
    h(Field, { key: "outfitLink", label: "\u9ED8\u8BA4\u670D\u9970\uFF08\u53EF\u9009\uFF09", hint: "\u5173\u8054\u672C\u5730\u7D20\u6750\u5E93\u670D\u9970\uFF1B\u6362\u88C5 / \u5C40\u90E8\u4FEE\u6539\u6A21\u5F0F\u4F1A\u5FFD\u7565\u9ED8\u8BA4\u670D\u9970\uFF0C\u4E0D\u4F1A\u548C\u76EE\u6807\u670D\u88C5\u51B2\u7A81" }, [
      h("select", {
        key: "sel",
        className: "iwb-input",
        value: draft.defaultOutfitId || "",
        onChange: function(e) {
          const id = e.target.value;
          const linked = outfitEntries.find(function(x) {
            return x.id === id;
          });
          updateDraft("defaultOutfitId", id);
          if (linked) updateDraft("defaultOutfit", linked.name);
        }
      }, [
        h("option", { key: "", value: "" }, "\u4E0D\u5173\u8054\u7D20\u6750\u5E93\u670D\u9970")
      ].concat(outfitEntries.map(function(o) {
        return h("option", { key: o.id, value: o.id }, o.name);
      })).concat(
        draft.defaultOutfitId && !outfitEntries.some(function(o) {
          return o.id === draft.defaultOutfitId;
        }) ? [h("option", { key: "missing", value: draft.defaultOutfitId }, "\u5DF2\u5931\u6548\u7D20\u6750\uFF1A" + draft.defaultOutfitId)] : []
      )),
      h("input", {
        key: "txt",
        type: "text",
        className: "iwb-input",
        style: { marginTop: "6px" },
        value: draft.defaultOutfit,
        placeholder: "\u6216\u586B\u5199\u9ED8\u8BA4\u670D\u9970\u6587\u672C\uFF0C\u4F8B\u5982\uFF1A\u767D\u8272\u886C\u886B\u914D\u6DF1\u8272\u80CC\u5E26\u88D9",
        onChange: function(e) {
          updateDraft("defaultOutfit", e.target.value);
        }
      })
    ]),
    h(
      Field,
      { key: "persona", label: "\u4EBA\u8BBE\uFF08\u4EC5\u5BF9\u8BDD / \u7075\u611F\u95EE\u7B54\uFF09", hint: "\u4E0D\u4F1A\u53D1\u7ED9\u751F\u56FE\u6A21\u578B\uFF0C\u7528\u4E8E\u5BF9\u8BDD\u521B\u4F5C\u3001\u8BED\u6C14\u548C\u6545\u4E8B\u80CC\u666F" },
      h("textarea", {
        className: "iwb-textarea",
        rows: 3,
        value: draft.persona || "",
        placeholder: "\u4F8B\u5982\uFF1A\u5916\u51B7\u5185\u70ED\u7684\u8D4F\u91D1\u730E\u4EBA\uFF0C\u8BF4\u8BDD\u7B80\u77ED\uFF0C\u4E60\u60EF\u7528\u884C\u52A8\u8868\u8FBE\u5173\u5FC3",
        onChange: function(e) {
          updateDraft("persona", e.target.value);
        }
      })
    )
  ]);
}
function renderRoleManageNode(v) {
  const { draft, note, setDraft, setNote, updateDraft } = v;
  const hasLegacy = ["fixed", "negative", "hairVariants", "situational"].some(function(k) {
    return String(draft[k] || "").trim() !== "";
  });
  const nodes = [
    h("div", { key: "row1", className: "iwb-config-grid" }, [
      h(
        Field,
        { key: "status", label: "\u72B6\u6001", hint: "\u9501\u5B9A\u540E\u7981\u6B62\u7F16\u8F91\u548C\u751F\u6210\uFF1B\u9700\u8981\u5148\u6539\u56DE\u53EF\u7528\u6216\u8349\u7A3F\u518D\u4FDD\u5B58" },
        h(
          "select",
          { className: "iwb-input", value: draft.status, onChange: function(e) {
            updateDraft("status", e.target.value);
          } },
          ROLE_STATUSES.map(function(s) {
            return h("option", { key: s, value: s }, s);
          })
        )
      ),
      h(
        Field,
        { key: "tags", label: "\u6807\u7B7E" },
        h("input", { type: "text", className: "iwb-input", value: draft.tags, placeholder: "\u84DD\u53D1, \u5C11\u5973", onChange: function(e) {
          updateDraft("tags", e.target.value);
        } })
      )
    ]),
    h(
      Field,
      { key: "aliases", label: "\u522B\u540D" },
      h("input", { type: "text", className: "iwb-input", value: draft.aliases, placeholder: "\u7528\u9017\u53F7\u5206\u9694", onChange: function(e) {
        updateDraft("aliases", e.target.value);
      } })
    ),
    h(
      Field,
      { key: "note", label: "\u7248\u672C\u8BF4\u660E\uFF08\u53EF\u9009\uFF09", hint: "\u4F1A\u8BB0\u5F55\u5728\u7248\u672C\u5FEB\u7167\u91CC" },
      h("input", { type: "text", className: "iwb-input", value: note, placeholder: "\u4F8B\u5982\uFF1A\u8865\u5145\u8138\u90E8\u951A\u70B9\u4E0E\u9ED8\u8BA4\u670D\u9970", onChange: function(e) {
        setNote(e.target.value);
      } })
    )
  ];
  if (hasLegacy) {
    nodes.push(h("div", { key: "legacy", className: "iwb-role-legacy" }, [
      h("span", { key: "t" }, "\u68C0\u6D4B\u5230\u65E7\u7248\u56FA\u5B9A\u7279\u5F81 / \u8D1F\u9762\u7EA6\u675F / \u53D1\u578B\u53D8\u4F53 / \u60C5\u5883\u7A7F\u642D\u5B57\u6BB5\u3002\u5B83\u4EEC\u4ECD\u4FDD\u7559\u517C\u5BB9\uFF0C\u4F46\u65B0\u754C\u9762\u4E0D\u518D\u7F16\u8F91\uFF1B\u53EF\u6E05\u9664\u65E7\u5B57\u6BB5\u3002"),
      h("button", {
        key: "clear",
        type: "button",
        className: "iwb-btn tiny",
        onClick: function() {
          setDraft(function(prev) {
            return Object.assign({}, prev, { fixed: "", negative: "", hairVariants: "", situational: "" });
          });
        }
      }, "\u6E05\u9664\u65E7\u7248\u5B57\u6BB5")
    ]));
  }
  return h("div", { key: "role-manage", className: "iwb-role-details-body" }, nodes);
}
function renderRolePreviewNode(v) {
  const { previewBusy, rolePreview, setPreviewOpen } = v;
  const preview = rolePreview;
  return h("details", {
    key: "role-preview",
    className: "iwb-role-advanced",
    onToggle: function(e) {
      setPreviewOpen(!!e.currentTarget.open);
    }
  }, [
    h("summary", { key: "s", className: "iwb-role-advanced-summary" }, ["\u5B9E\u9645\u89D2\u8272\u63D0\u793A\u8BCD\u9884\u89C8", roleTip("preview", "\u5B9E\u9645\u89D2\u8272\u63D0\u793A\u8BCD\u9884\u89C8")]),
    h("div", { key: "body", className: "iwb-role-advanced-body iwb-role-preview-body" }, [
      previewBusy ? h("div", { key: "loading", className: "iwb-foot-hint" }, "\u751F\u6210\u9884\u89C8\u4E2D\u2026") : preview && preview.error ? h("div", { key: "err", className: "iwb-live-err" }, "\u9884\u89C8\u5931\u8D25\uFF1A" + preview.error) : preview ? h(React.Fragment, { key: "preview" }, [
        h("div", { key: "meta", className: "iwb-role-preview-meta" }, [
          h("span", { key: "t" }, "\u89D2\u8272\u56FA\u5B9A\u8BBE\u5B9A"),
          h("span", { key: "n", className: cx("iwb-pill", preview.clipped && "lock") }, preview.identityLength + " / " + preview.maxChars + " \u5B57")
        ]),
        h("pre", { key: "p", className: "iwb-role-preview-text" }, preview.identity || "\uFF08\u6682\u65E0\u89D2\u8272\u8BBE\u5B9A\u5185\u5BB9\uFF09"),
        preview.description ? h("div", { key: "d", className: "iwb-foot-hint" }, "\u89D2\u8272\u51FA\u6F14\u53C2\u8003\u8BF4\u660E\uFF1A" + preview.description) : null,
        preview.warnings && preview.warnings.length ? h("div", { key: "w", className: "iwb-role-preview-warn" }, preview.warnings.map(function(w, i) {
          return h("div", { key: i }, "\xB7 " + w);
        })) : null
      ]) : h("div", { key: "idle", className: "iwb-foot-hint" }, "\u5C55\u5F00\u540E\u6839\u636E\u5F53\u524D\u8868\u5355\u81EA\u52A8\u751F\u6210\u3002")
    ])
  ]);
}

// src/client/workbench/RoleWorkspaceViews.js
function renderConsistencyNode(v) {
  const { actionBusy, adoptBestConsistencyBaseline, adoptHistoryBaseline, assistInfo, cancelRoleJob, consistencyAdviceFor, consistencyDraftOf, consistencyNote, consistencyPrompts, consistencyScenes, consistencyScore, creating, onOpenImage, parseConsistencyScenes, providerLabel, rerunConsistencyScene, rerunFailedOrLow, roleAssistBusy, roleAssistNote, roleJob, runConsistency, runRoleAssist, saveConsistency, saveConsistencyResult, selectedRole, setConsistencyNote, setConsistencyScenes, setConsistencyScore, toast, updateConsistencyDraft } = v;
  return !creating && selectedRole ? (function() {
    const c = selectedRole.consistency || { status: "pending", score: 0, note: "", version: "", results: [] };
    const statusLabel = c.status === "passed" ? "\u901A\u8FC7" : c.status === "failed" ? "\u672A\u901A\u8FC7" : c.results && c.results.length ? "\u5F85\u8BC4\u5206" : "\u672A\u6D4B\u8BD5";
    const scenes = parseConsistencyScenes();
    const sceneCount = scenes.length || consistencyPrompts.length || 2;
    const resultWithImage = c.results && c.results.length ? c.results.filter(function(r) {
      return r && r.historyId;
    }) : [];
    const adoptedConsistency = !!(selectedRole.baseline && selectedRole.baseline.source === "consistency" && resultWithImage.some(function(r) {
      return r.historyId === selectedRole.baseline.historyId;
    }));
    const baselineSuggestion = c.status === "passed" && resultWithImage.length && !adoptedConsistency ? h("div", { key: "baseline-suggest", className: "iwb-baseline-suggest" }, [
      h("span", { key: "t" }, "\u4E00\u81F4\u6027\u6D4B\u8BD5\u5DF2\u901A\u8FC7\uFF0C\u5EFA\u8BAE\u628A\u901A\u8FC7\u6D4B\u8BD5\u7684\u89D2\u8272\u56FE\u91C7\u7EB3\u4E3A\u65B0\u7684\u89D2\u8272\u57FA\u51C6"),
      h("button", {
        key: "b",
        type: "button",
        className: "iwb-btn tiny primary",
        disabled: !!actionBusy || selectedRole.status === "\u5DF2\u9501\u5B9A",
        onClick: function() {
          adoptBestConsistencyBaseline(c);
        }
      }, "\u91C7\u7EB3\u6700\u4F73\u7ED3\u679C\u4E3A\u57FA\u51C6")
    ]) : null;
    return h("div", { key: "tools", className: "iwb-role-section" }, [
      h("div", { key: "h", className: "iwb-section-head" }, [
        h("div", { key: "l", className: "iwb-section-head-left" }, [
          roleSectionTitle("\u4E00\u81F4\u6027\u6D4B\u8BD5", "consistency"),
          c.version ? h("span", { key: "v", className: "iwb-section-sub" }, "\u6D4B\u8BD5\u7248\u672C " + c.version) : null
        ])
      ]),
      h("div", { key: "line", className: "iwb-row", style: { flexWrap: "wrap" } }, [
        h("button", {
          key: "ct",
          type: "button",
          className: "iwb-btn small",
          disabled: !!actionBusy || selectedRole.status === "\u5DF2\u9501\u5B9A" || selectedRole.refs.length === 0,
          title: "\u6309\u4E0B\u65B9\u573A\u666F\u751F\u6210\u6D4B\u8BD5\u56FE\uFF0C\u7528\u4E8E\u4EBA\u5DE5\u68C0\u67E5\u89D2\u8272\u4E00\u81F4\u6027\uFF08\u4F1A\u8C03\u7528 " + providerLabel + " \u8BA1\u8D39\uFF09",
          onClick: runConsistency
        }, actionBusy === "consistency" ? "\u4E00\u81F4\u6027\u6D4B\u8BD5\u751F\u6210\u4E2D\u2026" : "\u751F\u6210 " + sceneCount + " \u5F20\u6D4B\u8BD5\u56FE"),
        c.results && c.results.length ? h("button", {
          key: "rerun-low",
          type: "button",
          className: "iwb-btn small",
          disabled: !!actionBusy || selectedRole.status === "\u5DF2\u9501\u5B9A",
          title: "\u91CD\u65B0\u751F\u6210\u5931\u8D25\u6216\u5F97\u5206\u4F4E\u4E8E 60 \u7684\u6D4B\u8BD5\u573A\u666F",
          onClick: rerunFailedOrLow
        }, "\u91CD\u8DD1\u5931\u8D25/\u4F4E\u5206") : null,
        actionBusy === "consistency" && roleJob && roleJob.id ? h("button", { key: "cancel", type: "button", className: "iwb-btn tiny", onClick: cancelRoleJob }, "\u53D6\u6D88") : null,
        roleJob && roleJob.kind === "consistency" ? h("span", { key: "stage", className: "iwb-foot-hint" }, roleJob.stage || "\u751F\u6210\u4E2D\u2026") : null,
        h("span", { key: "s", className: cx("iwb-pill", c.status === "passed" && "ok", c.status === "failed" && "lock") }, statusLabel),
        c.score ? h("span", { key: "sc", className: "iwb-foot-hint" }, "\u5E73\u5747\u5206 " + c.score) : null,
        h("span", { key: "n", className: "iwb-foot-hint" }, c.note || "\u5C1A\u672A\u8FD0\u884C\u4E00\u81F4\u6027\u6D4B\u8BD5")
      ]),
      baselineSuggestion,
      h("details", { key: "consistency-scenes", className: "iwb-role-prompt-view" }, [
        h("summary", { key: "s" }, "\u81EA\u5B9A\u4E49\u6D4B\u8BD5\u573A\u666F\uFF08\u6BCF\u884C\u4E00\u4E2A\uFF0C\u6700\u591A 3 \u4E2A\uFF09"),
        h("div", { key: "b", className: "iwb-role-prompt-list" }, [
          h("textarea", {
            key: "ta",
            className: "iwb-textarea",
            rows: 3,
            value: consistencyScenes,
            placeholder: "\u6BCF\u884C\u4E00\u4E2A\u6D4B\u8BD5\u573A\u666F\uFF1B\u7559\u7A7A\u4F7F\u7528\u9ED8\u8BA4\u573A\u666F",
            onChange: function(e) {
              setConsistencyScenes(e.target.value);
            }
          }),
          h("div", { key: "note", className: "iwb-foot-hint" }, "\u4F1A\u4E3A\u6BCF\u4E2A\u573A\u666F\u751F\u6210\u4E00\u5F20\u6D4B\u8BD5\u56FE\uFF0C\u5E76\u81EA\u52A8\u9644\u52A0\u89D2\u8272\u56FA\u5B9A\u8BBE\u5B9A\u4E0E\u4E00\u81F4\u6027\u7EA6\u675F\uFF1B\u7559\u7A7A\u4F7F\u7528\u9ED8\u8BA4\u573A\u666F\u3002")
        ])
      ]),
      c.results && c.results.length ? h("div", { key: "res", className: "iwb-consistency-grid" }, c.results.map(function(r, i) {
        const d = consistencyDraftOf(r, i);
        const p = r.historyId ? historyImagePath(r.historyId, 0) : "";
        const advice = consistencyAdviceFor(d.problems);
        return h("div", { key: d.key, className: cx("iwb-consistency-card", !p && "fail") }, [
          p ? h(Img, { key: "im", path: p, alt: r.prompt || "", onClick: function() {
            onOpenImage(p, r.prompt || "");
          } }) : h("div", { key: "fail", className: "iwb-live-err" }, r.error || "\u751F\u6210\u5931\u8D25"),
          h("div", { key: "body", className: "iwb-consistency-body" }, [
            h("div", { key: "p", className: "iwb-consistency-prompt", title: r.prompt || "" }, r.prompt || "\uFF08\u672A\u8BB0\u5F55\u573A\u666F\uFF09"),
            h("div", { key: "score", className: "iwb-consistency-score" }, [
              h("input", {
                key: "s",
                type: "number",
                min: 0,
                max: 100,
                className: "iwb-input small",
                placeholder: "\u5F97\u5206 0-100",
                value: d.score,
                onChange: function(e) {
                  updateConsistencyDraft(d.key, { score: e.target.value });
                },
                onBlur: function(e) {
                  const raw = String(e.target.value || "").trim();
                  const val = raw === "" ? null : Number(raw);
                  if (val !== null && (!Number.isFinite(val) || val < 0 || val > 100)) {
                    toast("\u5206\u6570\u9700\u4E3A 0-100", "error");
                    return;
                  }
                  saveConsistencyResult(i, d.key, { score: val });
                }
              }),
              h("span", { key: "h", className: "iwb-foot-hint" }, "\u95EE\u9898\u6807\u7B7E")
            ]),
            h("div", { key: "tags", className: "iwb-consistency-tags" }, CONSISTENCY_PROBLEM_TAGS.map(function(tag) {
              const active = d.problems.indexOf(tag) >= 0;
              return h("button", {
                key: tag,
                type: "button",
                className: cx("iwb-consistency-tag", active && "active"),
                "aria-pressed": active,
                onClick: function() {
                  const next = active ? d.problems.filter(function(x) {
                    return x !== tag;
                  }) : d.problems.concat([tag]);
                  updateConsistencyDraft(d.key, { problems: next });
                  saveConsistencyResult(i, d.key, { problems: next });
                }
              }, tag);
            })),
            h("input", {
              key: "note",
              type: "text",
              className: "iwb-input small",
              placeholder: "\u672C\u573A\u666F\u5907\u6CE8\uFF08\u53EF\u9009\uFF09",
              value: d.note,
              onChange: function(e) {
                updateConsistencyDraft(d.key, { note: e.target.value });
              },
              onBlur: function(e) {
                saveConsistencyResult(i, d.key, { note: String(e.target.value || "") });
              }
            }),
            advice.length || assistInfo.available ? h("div", { key: "adv", className: "iwb-consistency-advice" }, [
              advice.map(function(x, j) {
                return h("div", { key: "a" + j }, "\xB7 " + x);
              }),
              assistInfo.available ? h("div", { key: "ai", className: "iwb-consistency-ai" }, [
                h("button", {
                  key: "b",
                  type: "button",
                  className: "iwb-btn tiny iwb-btn-soft",
                  disabled: !!roleAssistBusy || selectedRole.status === "\u5DF2\u9501\u5B9A" || !assistInfo.available,
                  title: assistInfo.visionAvailable && selectedRole.refs.length ? "\u7528\u5F53\u524D DSH \u6A21\u578B\u7ED3\u5408\u53C2\u8003\u56FE\u548C\u4E00\u81F4\u6027\u95EE\u9898\u4FEE\u590D\u89D2\u8272\u8BBE\u5B9A" : "\u7528\u5F53\u524D DSH \u6A21\u578B\u6839\u636E\u4E00\u81F4\u6027\u95EE\u9898\u6574\u7406\u89D2\u8272\u8BBE\u5B9A",
                  onClick: function() {
                    const focus = "\u4E00\u81F4\u6027\u6D4B\u8BD5\u95EE\u9898\uFF1A" + (d.problems.length ? d.problems.join("\u3001") : "\u6574\u4F53\u4E00\u81F4\u6027") + (d.note ? "\uFF1B\u5907\u6CE8\uFF1A" + d.note : "") + "\u3002\u8BF7\u5F3A\u5316\u5BF9\u5E94\u89C6\u89C9\u951A\u70B9\uFF0C\u7ED9\u51FA\u4E00\u7248\u66F4\u7A33\u5B9A\u7684\u5916\u89C2\u63CF\u8FF0\u3002";
                    const action = assistInfo.visionAvailable && selectedRole.refs.length ? "extract" : "refine";
                    runRoleAssist(action, focus);
                  }
                }, roleAssistBusy === "extract" || roleAssistBusy === "refine" ? "AI \u4FEE\u590D\u4E2D\u2026" : assistInfo.visionAvailable && selectedRole.refs.length ? "AI \u7ED3\u5408\u53C2\u8003\u56FE\u4FEE\u590D\u8BBE\u5B9A" : "AI \u4FEE\u590D\u8BBE\u5B9A"),
                roleAssistNote ? h("span", { key: "n", className: "iwb-foot-hint" }, roleAssistNote) : null
              ]) : null
            ]) : null,
            h("div", { key: "acts", className: "iwb-consistency-actions" }, [
              h("button", {
                key: "rerun",
                type: "button",
                className: "iwb-btn tiny",
                disabled: !!actionBusy || selectedRole.status === "\u5DF2\u9501\u5B9A",
                onClick: function() {
                  rerunConsistencyScene(r.prompt);
                }
              }, "\u91CD\u8DD1\u672C\u573A\u666F"),
              p ? h("button", { key: "view", type: "button", className: "iwb-btn tiny", onClick: function() {
                onOpenImage(p, r.prompt || "");
              } }, "\u5927\u56FE") : null,
              p ? h("button", {
                key: "baseline",
                type: "button",
                className: "iwb-btn tiny",
                disabled: !!actionBusy || selectedRole.status === "\u5DF2\u9501\u5B9A",
                title: "\u628A\u8FD9\u5F20\u6D4B\u8BD5\u56FE\u91C7\u7EB3\u4E3A\u89D2\u8272\u65B0\u57FA\u51C6\uFF0C\u540E\u7EED\u751F\u6210\u4F18\u5148\u53C2\u8003\u5B83",
                onClick: function() {
                  adoptHistoryBaseline(r.historyId, {
                    prompt: r.prompt,
                    source: "consistency",
                    note: "\u4ECE\u4E00\u81F4\u6027\u6D4B\u8BD5\u7ED3\u679C\u91C7\u7EB3\u4E3A\u57FA\u51C6"
                  });
                }
              }, "\u8BBE\u4E3A\u57FA\u51C6") : null
            ]),
            r.error ? h("div", { key: "e", className: "iwb-live-err" }, r.error) : null
          ])
        ]);
      })) : null,
      c.results && c.results.length ? h("div", { key: "score", className: "iwb-consistency-score" }, [
        h("input", { key: "s", type: "number", min: 0, max: 100, className: "iwb-input small", placeholder: "\u603B\u4F53\u5206\u6570 0-100", value: consistencyScore, onChange: function(e) {
          setConsistencyScore(e.target.value);
        } }),
        h("input", { key: "n", type: "text", className: "iwb-input small", placeholder: "\u8BC4\u5206\u8BF4\u660E\uFF08\u53EF\u9009\uFF09", value: consistencyNote, onChange: function(e) {
          setConsistencyNote(e.target.value);
        } }),
        h("button", { key: "p", type: "button", className: "iwb-btn tiny", disabled: !!actionBusy, onClick: function() {
          saveConsistency("passed");
        } }, "\u6807\u8BB0\u901A\u8FC7"),
        h("button", { key: "f", type: "button", className: "iwb-btn tiny", disabled: !!actionBusy, onClick: function() {
          saveConsistency("failed");
        } }, "\u672A\u901A\u8FC7")
      ]) : null
    ]);
  })() : null;
}
function renderVersionsNode(v) {
  const { compareVersion, creating, latestVersion, rollback, selectedRole } = v;
  return !creating && selectedRole ? h("div", { key: "versions", className: "iwb-role-section" }, [
    h("div", { key: "h", className: "iwb-section-head" }, [
      h("div", { key: "l", className: "iwb-section-head-left" }, [
        roleSectionTitle("\u7248\u672C\u8BB0\u5F55", "versions"),
        h("span", { key: "c", className: "iwb-section-sub" }, selectedRole.versions.length + " \u4E2A\u7248\u672C")
      ])
    ]),
    h("div", { key: "list", className: "iwb-version-list" }, selectedRole.versions.slice().reverse().map(function(v2) {
      return h("div", { key: v2.version, className: "iwb-version-row" }, [
        h("div", { key: "m", className: "iwb-version-meta" }, [
          h("span", { key: "v", className: "iwb-version-tag" }, v2.version),
          h("span", { key: "n", className: "iwb-version-note" }, v2.note || "\u4FDD\u5B58\u4FEE\u6539"),
          h("span", { key: "t", className: "iwb-version-time" }, formatTime(v2.time))
        ]),
        v2.version !== latestVersion ? h("div", { key: "acts", className: "iwb-row" }, [
          h("button", { key: "c", type: "button", className: "iwb-btn tiny", onClick: function() {
            compareVersion(v2.version);
          } }, "\u5BF9\u6BD4"),
          h("button", { key: "r", type: "button", className: "iwb-btn tiny", onClick: function() {
            rollback(v2.version);
          } }, "\u56DE\u6EDA")
        ]) : h("span", { key: "cur", className: "iwb-foot-hint" }, "\u5F53\u524D\u7248\u672C")
      ]);
    }))
  ]) : null;
}
function renderDangerNode(v) {
  const { creating, deleteArmed, removeSelectedRole, saving, selectedRole, setDeleteArmed } = v;
  return !creating && selectedRole ? h("div", { key: "danger", className: "iwb-role-danger" }, [
    h("button", {
      key: "del",
      type: "button",
      className: cx("iwb-btn small", deleteArmed ? "danger confirm" : "danger"),
      disabled: saving,
      onClick: removeSelectedRole
    }, deleteArmed ? "\u786E\u8BA4\u5220\u9664" : "\u5220\u9664\u89D2\u8272"),
    deleteArmed ? h("button", { key: "cancel", type: "button", className: "iwb-btn small", disabled: saving, onClick: function() {
      setDeleteArmed(false);
    } }, "\u53D6\u6D88") : null,
    h("span", { key: "hint", className: "iwb-foot-hint" }, "\u5220\u9664\u540E\u4F1A\u79FB\u5165\u56DE\u6536\u7AD9\uFF0C\u53EF\u5728\u5DE6\u4FA7\u300C\u56DE\u6536\u7AD9\u300D\u6062\u590D")
  ]) : null;
}
function renderRoleWorkspace(v) {
  const { actionBusy, addDraftRefFiles, addReferenceFile, adoptBestConsistencyBaseline, adoptHistoryBaseline, assistInfo, baselineSourceText, cancelRoleJob, compare, compareDialogRef, compareVersion, consistencyAdviceFor, consistencyDraftOf, consistencyNote, consistencyPrompts, consistencyScenes, consistencyScore, createKind, createKindLabel, createRefBusy, creating, deleteArmed, detailBusy, draft, draftRefFileRef, draftRefs, filter, genConfirm, generateExpression, generateFullBody, generatePortrait, generateThreeView, latestVersion, loadRoleList, onAnalyzeReference, onOpenImage, onUseRole, openTrash, parseConsistencyScenes, primaryRef, providerLabel, refBusy, refFileRef, removeDraftRef, removeReference, removeSelectedRole, rerunConsistencyScene, rerunFailedOrLow, restoreFromTrash, roleAssetPrompts, roleAssistBusy, roleAssistNote, roleJob, roleListBusy, roleMoreBusy, roleTotal, roles, rollback, runConsistency, runRoleAssist, saveConsistency, saveConsistencyResult, saveRole, saving, search, selectRole, selectedId, selectedRole, setCompare, setConsistencyNote, setConsistencyScenes, setConsistencyScore, setCreateGen, setCreateGenTouched, setCreating, setDeleteArmed, setDraft, setDraftPrimary, setDraftRefs, setFilter, setNote, setPrimary, setReferenceType, setSearch, setSelectedId, setTrashOpen, setUploadRefRole, startCreate, toast, toggleFavorite, trashBusy, trashDialogRef, trashItems, trashLoading, trashOpen, updateConsistencyDraft, updateDraft, updateDraftRef, uploadRefRole, visibleRoles } = v;
  const promptExtraField = function() {
    return renderPromptExtraField(v);
  };
  const roleAssistBar = function(opts) {
    return renderRoleAssistBar(v, opts);
  };
  const roleDetailsNode = function() {
    return renderRoleDetailsNode(v);
  };
  const roleManageNode = function() {
    return renderRoleManageNode(v);
  };
  const rolePreviewNode = function() {
    return renderRolePreviewNode(v);
  };
  const consistencyNode = renderConsistencyNode(v);
  const versionsNode = renderVersionsNode(v);
  const dangerNode = renderDangerNode(v);
  return h(React.Fragment, null, [
    h("div", { key: "layout", className: "iwb-role-layout iwb-role-simple" }, [
      h("aside", { key: "list", className: "iwb-side" }, [
        h("div", { key: "hd", className: "iwb-side-head" }, [
          h("div", { key: "t" }, [
            h("div", { key: "a", className: "iwb-side-title" }, "\u89D2\u8272\u5E93"),
            h("div", { key: "b", className: "iwb-side-sub" }, roleTotal ? "\u5171 " + roleTotal + " \u4E2A\u89D2\u8272" : "\u72EC\u7ACB\u4EBA\u7269\u8D44\u4EA7")
          ]),
          h("button", { key: "n", type: "button", className: cx("iwb-btn small", roleTotal === 0 ? "primary" : "iwb-btn-soft"), onClick: startCreate }, [
            h(Icon, { key: "i", name: "plus", size: 13 }),
            "\u65B0\u5EFA\u89D2\u8272"
          ])
        ]),
        h("div", { key: "search", className: "iwb-search-row" }, h(SearchInput, {
          key: "s",
          value: search,
          placeholder: "\u641C\u7D22\u89D2\u8272",
          onChange: function(e) {
            setSearch(e.target.value);
          },
          onClear: function() {
            setSearch("");
          }
        })),
        h("div", { key: "chips", className: "iwb-chip-row" }, [["all", "\u5168\u90E8"], ["favorite", "\u6536\u85CF"]].map(function(x) {
          return h("button", {
            key: x[0],
            type: "button",
            className: cx("iwb-chip", filter === x[0] && "active"),
            "aria-pressed": filter === x[0],
            onClick: function() {
              setFilter(x[0]);
            }
          }, x[1]);
        })),
        h("div", { key: "roles", className: "iwb-shelf-list" }, [
          roleListBusy && visibleRoles.length === 0 ? h("div", { key: "loading", className: "iwb-empty" }, "\u8BFB\u53D6\u89D2\u8272\u5E93\u2026") : visibleRoles.length === 0 ? h("div", { key: "empty", className: "iwb-empty" }, [
            h("div", { key: "a" }, roleTotal === 0 ? "\u8FD8\u6CA1\u6709\u89D2\u8272" : "\u6CA1\u6709\u5339\u914D\u7684\u89D2\u8272"),
            h("div", { key: "b", className: "iwb-empty-sub" }, roleTotal === 0 ? "\u70B9\u51FB\u300C\u65B0\u5EFA\u89D2\u8272\u300D\u5EFA\u7ACB\u7B2C\u4E00\u4E2A\u89D2\u8272\u8D44\u4EA7" : "\u6362\u4E2A\u5173\u952E\u8BCD\u6216\u7B5B\u9009\u6761\u4EF6")
          ]) : h(React.Fragment, { key: "items" }, visibleRoles.map(function(role) {
            const pr = rolePrimaryRefOf(role);
            const sub = [role.status === "\u5DF2\u9501\u5B9A" ? "\u5DF2\u9501\u5B9A" : "", role.tags].filter(Boolean).join(" \xB7 ") || role.appearance || "\u672A\u586B\u5199\u63CF\u8FF0";
            return h("div", {
              key: role.id,
              role: "button",
              tabIndex: 0,
              "aria-label": "\u89D2\u8272 " + (role.name || ""),
              className: cx("iwb-asset-card", "iwb-role-card", selectedId === role.id && !creating && "active"),
              onClick: function() {
                selectRole(role);
              },
              onKeyDown: function(ev) {
                if (ev.key === "Enter" || ev.key === " ") {
                  ev.preventDefault();
                  selectRole(role);
                }
              }
            }, [
              h(
                "div",
                { key: "av", className: "iwb-asset-thumb" },
                pr ? h(Img, { path: roleRefPath(role.id, pr.id), alt: role.name }) : h("div", { className: "iwb-role-initial" }, String(role.name || "\u89D2").slice(0, 1))
              ),
              h("div", { key: "meta", className: "iwb-asset-meta" }, [
                h("div", { key: "n", className: "iwb-asset-name", title: role.name }, role.name),
                h("div", { key: "t", className: "iwb-asset-tag" }, sub)
              ]),
              h("button", {
                key: "fav",
                type: "button",
                className: cx("iwb-role-star", role.favorite && "on"),
                title: role.favorite ? "\u53D6\u6D88\u6536\u85CF" : "\u6536\u85CF",
                onClick: function(ev) {
                  toggleFavorite(role, ev);
                }
              }, role.favorite ? "\u2605" : "\u2606")
            ]);
          })),
          visibleRoles.length > 0 && visibleRoles.length < roleTotal ? h("button", {
            key: "more",
            type: "button",
            className: "iwb-btn small",
            style: { margin: "6px 0", flexShrink: 0 },
            disabled: roleMoreBusy,
            onClick: function() {
              loadRoleList({ append: true });
            }
          }, roleMoreBusy ? "\u52A0\u8F7D\u4E2D\u2026" : "\u52A0\u8F7D\u66F4\u591A\uFF08" + visibleRoles.length + " / " + roleTotal + "\uFF09") : null
        ]),
        h("div", { key: "foot", className: "iwb-role-side-foot" }, [
          h("button", { key: "trash", type: "button", className: "iwb-link", onClick: openTrash }, "\u56DE\u6536\u7AD9")
        ])
      ]),
      h("main", { key: "main", className: "iwb-role-main" }, [
        !creating && !selectedRole ? selectedId || detailBusy ? h("div", { key: "loading", className: "iwb-empty iwb-asset-empty", style: { margin: "auto" } }, [
          h("span", { key: "s", className: "iwb-spinner" }),
          h("span", { key: "t" }, "\u8BFB\u53D6\u89D2\u8272\u8BE6\u60C5\u2026")
        ]) : h("div", { key: "empty", className: "iwb-empty iwb-asset-empty", style: { margin: "auto" } }, [
          h(Icon, { key: "i", name: "user", size: 30 }),
          h("div", { key: "a" }, "\u8FD8\u6CA1\u6709\u89D2\u8272"),
          h("div", { key: "b", className: "iwb-empty-sub" }, "\u70B9\u51FB\u300C\u65B0\u5EFA\u89D2\u8272\u300D\uFF0C\u586B\u540D\u79F0\u548C\u5916\u89C2\u63CF\u8FF0\u5373\u53EF\uFF1B\u4E5F\u53EF\u4EE5\u4E0A\u4F20\u53C2\u8003\u56FE\u540E\u751F\u6210\u5934\u50CF\u3001\u5168\u8EAB\u56FE\u3001\u8F6C\u9762\u677F\u548C\u8868\u60C5\u3002")
        ]) : h("div", { key: "panel", className: cx("iwb-role-panel", creating && "iwb-role-creating") }, [
          h("div", { key: "hd", className: cx("iwb-role-panel-head", creating && "iwb-role-create-head") }, [
            h("div", { key: "t" }, [
              h("div", { key: "a", className: "iwb-role-panel-title-row" }, [
                h("span", { key: "t", className: "iwb-role-panel-title" }, creating ? "\u65B0\u5EFA\u89D2\u8272" : "\u89D2\u8272\u8BE6\u60C5"),
                roleTip(creating ? "createBasics" : "overview", creating ? "\u65B0\u5EFA\u89D2\u8272" : "\u89D2\u8272\u8BE6\u60C5")
              ]),
              h("div", { key: "b", className: "iwb-role-panel-sub" }, creating ? "\u586B\u5199\u540D\u79F0\u548C\u5916\u89C2\u63CF\u8FF0\u5373\u53EF\uFF1B\u53C2\u8003\u56FE\u53EF\u9009" : selectedRole ? "\u53C2\u8003\u56FE " + selectedRole.refs.length + " \u5F20 \xB7 \u7248\u672C " + selectedRole.versions.length + " \u4E2A" + (selectedRole.status === "\u5DF2\u9501\u5B9A" ? " \xB7 \u5DF2\u9501\u5B9A" : "") : "")
            ]),
            !creating && selectedRole ? h("div", { key: "acts", className: "iwb-row" }, [
              h("button", {
                key: "use",
                type: "button",
                className: "iwb-btn small",
                disabled: selectedRole.refs.length === 0,
                title: selectedRole.refs.length === 0 ? "\u5148\u751F\u6210\u6216\u4E0A\u4F20\u81F3\u5C11\u4E00\u5F20\u53C2\u8003\u56FE" : "\u5E26\u5165\u56FE\u7247\u521B\u4F5C\u7684\u300C\u89D2\u8272\u51FA\u6F14\u300D\u6A21\u5F0F",
                onClick: function() {
                  onUseRole && onUseRole(selectedRole);
                }
              }, [h(Icon, { key: "i", name: "sparkles", size: 13 }), "\u7528\u4E8E\u89D2\u8272\u51FA\u6F14"])
            ]) : null
          ]),
          h("div", { key: "body", className: cx("iwb-role-panel-body", creating && "iwb-role-create-body") }, creating ? h("div", { key: "create", className: "iwb-role-create" }, [
            h("div", { key: "grid", className: "iwb-role-create-grid" }, [
              h("section", { key: "basics", className: "iwb-role-create-card" }, [
                h("div", { key: "head", className: "iwb-role-create-card-head" }, [
                  h("div", { key: "t" }, [
                    roleCardTitle("\u57FA\u7840\u8BBE\u5B9A", "createBasics"),
                    h("div", { key: "b", className: "iwb-role-create-card-sub" }, "\u540D\u79F0\u4E0E\u5916\u89C2\u63CF\u8FF0\u4F1A\u5199\u5165\u540E\u7EED\u53C2\u8003\u56FE\u7684\u751F\u6210\u63D0\u793A\u8BCD")
                  ])
                ]),
                h(
                  Field,
                  { key: "name", label: "\u89D2\u8272\u540D\u79F0" },
                  h("input", { type: "text", className: "iwb-input", value: draft.name, placeholder: "\u4F8B\u5982\uFF1A\u5C0F\u9C7C", onChange: function(e) {
                    updateDraft("name", e.target.value);
                  } })
                ),
                h(
                  Field,
                  { key: "appearance", label: "\u5916\u89C2\u63CF\u8FF0", hint: "\u53EA\u5199\u4EBA\u7269\u672C\u4F53\uFF1A\u53D1\u578B\u3001\u4E94\u5B98\u3001\u4F53\u578B\u3001\u6C14\u8D28\u4E0E\u6807\u5FD7\u914D\u9970\uFF1B\u670D\u88C5\u4EA4\u7ED9\u9ED8\u8BA4\u670D\u9970\u6216\u53C2\u8003\u56FE" },
                  h("textarea", {
                    className: "iwb-textarea iwb-role-create-appearance",
                    rows: 5,
                    value: draft.appearance,
                    placeholder: "\u4F8B\u5982\uFF1A\u94F6\u53D1\u7EA2\u77B3\u7684\u5C11\u5973\uFF0C\u9F50\u80A9\u76F4\u53D1\u5E26\u8584\u5218\u6D77\uFF0C\u51B7\u6DE1\u6C14\u8D28\uFF0C\u5DE6\u8033\u94F6\u8272\u8033\u5760",
                    onChange: function(e) {
                      updateDraft("appearance", e.target.value);
                    }
                  })
                ),
                roleAssistBar({ hasRefs: draftRefs.length > 0 })
              ]),
              h("div", { key: "side", className: "iwb-role-create-side" }, [
                h("section", { key: "refs", className: "iwb-role-create-card" }, [
                  h("div", { key: "h", className: "iwb-role-create-card-head" }, [
                    h("div", { key: "t" }, [
                      roleCardTitle("\u53C2\u8003\u56FE", "createRefs"),
                      h("div", { key: "b", className: "iwb-role-create-card-sub" }, draftRefs.length ? "\u5DF2\u6DFB\u52A0 " + draftRefs.length + " / 6 \u5F20\uFF0C\u751F\u6210\u65F6\u4F1A\u5E26\u5165\u4EE5\u4FDD\u6301\u89D2\u8272\u4E00\u81F4" : "\u53EF\u9009\uFF1B\u4E0A\u4F20\u540E\u9ED8\u8BA4\u751F\u6210\u8F6C\u9762\u677F")
                    ]),
                    h("button", {
                      key: "u",
                      type: "button",
                      className: "iwb-btn small",
                      disabled: createRefBusy || draftRefs.length >= 6,
                      onClick: function() {
                        if (draftRefFileRef.current) draftRefFileRef.current.click();
                      }
                    }, createRefBusy ? "\u8BFB\u53D6\u4E2D\u2026" : [h(Icon, { key: "i", name: "upload", size: 12 }), draftRefs.length ? "\u7EE7\u7EED\u4E0A\u4F20" : "\u4E0A\u4F20"]),
                    h("input", {
                      key: "f",
                      ref: draftRefFileRef,
                      type: "file",
                      accept: "image/*",
                      multiple: true,
                      style: { display: "none" },
                      onChange: function(ev) {
                        const files = ev.target.files ? Array.from(ev.target.files) : [];
                        ev.target.value = "";
                        addDraftRefFiles(files);
                      }
                    })
                  ]),
                  draftRefs.length ? h("div", { key: "grid", className: "iwb-ref-grid iwb-draft-ref-grid" }, draftRefs.map(function(ref) {
                    return h("div", { key: ref.localId, className: cx("iwb-role-ref", "iwb-role-draft-ref", ref.primary && "primary") }, [
                      h("div", { key: "im", className: "iwb-role-ref-img iwb-role-draft-ref-img" }, [
                        h("img", { key: "img", src: ref.dataUrl, alt: ref.label || ref.name }),
                        ref.primary ? h("span", { key: "p", className: "iwb-pill ok iwb-role-draft-ref-badge" }, "\u4E3B\u53C2\u8003") : null,
                        h("button", {
                          key: "rm",
                          type: "button",
                          className: "iwb-role-draft-ref-remove",
                          title: "\u79FB\u9664",
                          "aria-label": "\u79FB\u9664\u53C2\u8003\u56FE",
                          onClick: function() {
                            removeDraftRef(ref.localId);
                          }
                        }, h(Icon, { name: "x", size: 12 }))
                      ]),
                      h("div", { key: "meta", className: "iwb-role-draft-ref-body" }, [
                        h("input", {
                          key: "l",
                          type: "text",
                          className: "iwb-input small",
                          value: ref.label,
                          placeholder: "\u6807\u7B7E\uFF08\u53EF\u9009\uFF09",
                          "aria-label": "\u53C2\u8003\u56FE\u6807\u7B7E",
                          onChange: function(e) {
                            updateDraftRef(ref.localId, { label: e.target.value });
                          }
                        }),
                        h("select", {
                          key: "rr",
                          className: "iwb-input small",
                          value: ref.refRole || "\u53C2\u8003\u56FE",
                          "aria-label": "\u53C2\u8003\u56FE\u7C7B\u578B",
                          onChange: function(e) {
                            updateDraftRef(ref.localId, { refRole: e.target.value });
                          }
                        }, ROLE_REF_ROLE_OPTIONS.map(function(opt) {
                          return h("option", { key: opt, value: opt }, opt);
                        })),
                        h("button", {
                          key: "sp",
                          type: "button",
                          className: "iwb-role-draft-ref-set",
                          disabled: ref.primary,
                          onClick: function() {
                            setDraftPrimary(ref.localId);
                          }
                        }, ref.primary ? "\u5F53\u524D\u4E3B\u53C2\u8003" : "\u8BBE\u4E3A\u4E3B\u53C2\u8003")
                      ])
                    ]);
                  })) : h("button", {
                    key: "empty",
                    type: "button",
                    className: "iwb-role-ref-empty",
                    disabled: createRefBusy,
                    onClick: function() {
                      if (draftRefFileRef.current) draftRefFileRef.current.click();
                    }
                  }, [
                    h(Icon, { key: "i", name: "upload", size: 20 }),
                    h("strong", { key: "t" }, createRefBusy ? "\u8BFB\u53D6\u4E2D\u2026" : "\u70B9\u51FB\u4E0A\u4F20\u53C2\u8003\u56FE"),
                    h("span", { key: "s" }, "\u652F\u6301\u591A\u5F20\u56FE\u7247\uFF0C\u6700\u591A 6 \u5F20\uFF1B\u4E5F\u53EF\u4EE5\u4E0D\u4E0A\u4F20\u76F4\u63A5\u6309\u63CF\u8FF0\u751F\u6210")
                  ])
                ]),
                h("section", { key: "kind", className: "iwb-role-create-card" }, [
                  h("div", { key: "h", className: "iwb-role-create-card-head" }, [
                    h("div", { key: "t" }, [
                      roleCardTitle("\u521B\u5EFA\u540E\u751F\u6210", "createGenerate"),
                      h("div", { key: "b", className: "iwb-role-create-card-sub" }, "\u9009\u62E9\u540C\u6B65\u751F\u6210\u7684\u7B2C\u4E00\u5F20\u53C2\u8003\u56FE\uFF1B\u4EC5\u521B\u5EFA\u53EF\u5148\u4FDD\u5B58\u8BBE\u5B9A")
                    ])
                  ]),
                  h("div", { key: "kinds", className: "iwb-role-kind-grid" }, [
                    ["portrait", "\u5934\u50CF", "\u6B63\u9762\u5934\u50CF / \u80F8\u50CF"],
                    ["fullBody", "\u5168\u8EAB\u56FE", "\u6B63\u9762\u5168\u8EAB\u7AD9\u59FF"],
                    ["threeView", "\u8F6C\u9762\u677F", "\u591A\u89D2\u5EA6\u8BBE\u5B9A\u56FE"],
                    ["expression", "\u8868\u60C5", "3\xD73 \u4E5D\u5BAB\u683C"]
                  ].map(function(x) {
                    const active = createKind === x[0];
                    return h("button", {
                      key: x[0],
                      type: "button",
                      className: cx("iwb-role-kind-btn", active && "active"),
                      "aria-pressed": active,
                      onClick: function() {
                        setCreateGenTouched(true);
                        setCreateGen(x[0]);
                      }
                    }, [
                      h("span", { key: "l", className: "iwb-role-kind-label" }, x[1]),
                      h("span", { key: "d", className: "iwb-role-kind-desc" }, x[2]),
                      active ? h("span", { key: "c", className: "iwb-role-kind-check" }, h(Icon, { name: "check", size: 10 })) : null
                    ]);
                  })),
                  promptExtraField(),
                  h("div", { key: "note", className: "iwb-role-create-note" }, draftRefs.length ? "\u751F\u6210\u4F1A\u5E26\u5165\u5DF2\u4E0A\u4F20\u53C2\u8003\u56FE\uFF0C\u5E76\u8C03\u7528 " + providerLabel + " \u8BA1\u8D39\u3002" : "\u672A\u4E0A\u4F20\u53C2\u8003\u56FE\u65F6\u4F1A\u6309\u5916\u89C2\u63CF\u8FF0\u76F4\u63A5\u751F\u6210\uFF1B\u4E5F\u53EF\u4EE5\u70B9\u5E95\u90E8\u300C\u4EC5\u521B\u5EFA\u300D\u5148\u4FDD\u5B58\u89D2\u8272\u3002")
                ])
              ])
            ]),
            h("details", { key: "details", className: "iwb-role-advanced" }, [
              h("summary", { key: "s", className: "iwb-role-advanced-summary" }, ["\u89D2\u8272\u7EC6\u8282\uFF08\u89C6\u89C9\u951A\u70B9 / \u9501\u5B9A\u9879 / \u9ED8\u8BA4\u9020\u578B / \u4EBA\u8BBE\uFF09", roleTip("details", "\u89D2\u8272\u7EC6\u8282")]),
              h("div", { key: "body", className: "iwb-role-advanced-body" }, roleDetailsNode())
            ]),
            h("details", { key: "manage", className: "iwb-role-advanced" }, [
              h("summary", { key: "s", className: "iwb-role-advanced-summary" }, ["\u7BA1\u7406\u4FE1\u606F\uFF08\u72B6\u6001 / \u6807\u7B7E / \u522B\u540D / \u7248\u672C\u8BF4\u660E\uFF09", roleTip("manage", "\u7BA1\u7406\u4FE1\u606F")]),
              h("div", { key: "body", className: "iwb-role-advanced-body" }, roleManageNode())
            ]),
            rolePreviewNode()
          ]) : [
            selectedRole && selectedRole.status === "\u5DF2\u9501\u5B9A" ? h("div", { key: "locked", className: "iwb-validation iwb-locked-hint" }, "\u8BE5\u89D2\u8272\u5DF2\u9501\u5B9A\uFF1A\u7F16\u8F91\u3001\u53C2\u8003\u56FE\u53D8\u66F4\u3001\u751F\u6210\u548C\u56DE\u6EDA\u90FD\u4F1A\u88AB\u62D2\u7EDD\u3002\u9700\u8981\u4FEE\u6539\u65F6\uFF0C\u5728\u4E0B\u65B9\u300C\u7BA1\u7406\u4FE1\u606F\u300D\u628A\u72B6\u6001\u6539\u4E3A\u300C\u53EF\u7528\u300D\u6216\u300C\u8349\u7A3F\u300D\u518D\u4FDD\u5B58\u3002") : null,
            h("div", { key: "identity", className: "iwb-role-identity" }, [
              h(
                "div",
                { key: "av", className: "iwb-role-avatar" },
                primaryRef ? h(Img, { path: roleRefPath(selectedRole.id, primaryRef.id), alt: selectedRole.name, onClick: function() {
                  onOpenImage(roleRefPath(selectedRole.id, primaryRef.id), selectedRole.name + " \xB7 " + primaryRef.label);
                } }) : h("div", { className: "iwb-role-initial big" }, String(selectedRole.name || "\u89D2").slice(0, 1))
              ),
              h("div", { key: "fields", style: { flex: 1, minWidth: 0 } }, [
                h(
                  Field,
                  { key: "name", label: "\u89D2\u8272\u540D\u79F0" },
                  h("input", {
                    type: "text",
                    className: "iwb-input iwb-role-name-input",
                    value: draft.name,
                    placeholder: "\u89D2\u8272\u540D",
                    onChange: function(e) {
                      updateDraft("name", e.target.value);
                    }
                  })
                ),
                h("div", { key: "meta", className: "iwb-role-stats" }, "\u53C2\u8003\u56FE " + selectedRole.refs.length + " \u5F20 \xB7 \u57FA\u51C6\uFF1A" + (primaryRef ? primaryRef.label : "\u672A\u8BBE\u7F6E") + (baselineSourceText ? " \xB7 " + baselineSourceText : ""))
              ])
            ]),
            h("section", { key: "appearance", className: "iwb-role-section iwb-role-appearance-section" }, [
              h("div", { key: "h", className: "iwb-section-head" }, [
                h("div", { key: "l", className: "iwb-section-head-left" }, [
                  roleSectionTitle("\u5916\u89C2\u63CF\u8FF0", "appearance")
                ])
              ]),
              h("textarea", {
                key: "ta",
                className: "iwb-textarea iwb-role-appearance-textarea",
                rows: 4,
                value: draft.appearance,
                "aria-label": "\u5916\u89C2\u63CF\u8FF0",
                placeholder: "\u4F8B\u5982\uFF1A\u94F6\u53D1\u7EA2\u77B3\u7684\u5C11\u5973\uFF0C\u9F50\u80A9\u76F4\u53D1\u5E26\u8584\u5218\u6D77\uFF0C\u51B7\u6DE1\u6C14\u8D28\uFF0C\u5DE6\u8033\u94F6\u8272\u8033\u5760",
                onChange: function(e) {
                  updateDraft("appearance", e.target.value);
                }
              }),
              roleAssistBar({ hasRefs: !!(selectedRole && selectedRole.refs && selectedRole.refs.length) })
            ]),
            h("section", { key: "refs", className: "iwb-role-section" }, [
              h("div", { key: "h", className: "iwb-section-head" }, [
                h("div", { key: "l", className: "iwb-section-head-left" }, [
                  roleSectionTitle("\u53C2\u8003\u56FE", "references"),
                  h("span", { key: "c", className: "iwb-section-sub" }, selectedRole.refs.length + " \u5F20")
                ]),
                h("div", { key: "a", className: "iwb-row" }, [
                  h("select", {
                    key: "rr",
                    className: "iwb-input small iwb-role-upload-type",
                    value: uploadRefRole,
                    disabled: refBusy || selectedRole.status === "\u5DF2\u9501\u5B9A",
                    title: "\u4E0A\u4F20\u53C2\u8003\u56FE\u65F6\u4F7F\u7528\u7684\u7C7B\u578B",
                    "aria-label": "\u4E0A\u4F20\u53C2\u8003\u56FE\u7C7B\u578B",
                    onChange: function(e) {
                      setUploadRefRole(e.target.value);
                    }
                  }, ROLE_REF_ROLE_OPTIONS.map(function(opt) {
                    return h("option", { key: opt, value: opt }, opt);
                  })),
                  h("button", {
                    key: "u",
                    type: "button",
                    className: "iwb-btn small",
                    disabled: refBusy || selectedRole.status === "\u5DF2\u9501\u5B9A",
                    onClick: function() {
                      if (refFileRef.current) refFileRef.current.click();
                    }
                  }, refBusy ? "\u4E0A\u4F20\u4E2D\u2026" : "\u4E0A\u4F20\u53C2\u8003\u56FE"),
                  h("input", {
                    key: "f",
                    ref: refFileRef,
                    type: "file",
                    accept: "image/*",
                    style: { display: "none" },
                    onChange: function(ev) {
                      const file = ev.target.files && ev.target.files[0];
                      ev.target.value = "";
                      if (file) addReferenceFile(file);
                    }
                  })
                ])
              ]),
              selectedRole.status === "\u5DF2\u9501\u5B9A" ? h("div", { key: "hint", className: "iwb-foot-hint" }, "\u89D2\u8272\u5DF2\u9501\u5B9A\uFF0C\u89E3\u9501\u540E\u624D\u80FD\u4FEE\u6539\u53C2\u8003\u56FE") : null,
              selectedRole.refs.length === 0 ? h("div", { key: "empty", className: "iwb-empty", style: { padding: "16px 10px" } }, [
                h("div", { key: "a" }, "\u8FD8\u6CA1\u6709\u53C2\u8003\u56FE"),
                h("div", { key: "b", className: "iwb-empty-sub" }, "\u4E0A\u4F20\u4E00\u5F20\u89D2\u8272\u56FE\uFF0C\u6216\u76F4\u63A5\u5728\u4E0B\u65B9\u6309\u8BBE\u5B9A\u751F\u6210")
              ]) : h("div", { key: "grid", className: "iwb-ref-grid" }, selectedRole.refs.map(function(ref) {
                const path = roleRefPath(selectedRole.id, ref.id);
                return h("div", { key: ref.id, className: cx("iwb-role-ref", ref.primary && "primary") }, [
                  h("div", { key: "im", className: "iwb-role-ref-img" }, h(Img, { path, alt: ref.label, onClick: function() {
                    onOpenImage(path, selectedRole.name + " \xB7 " + ref.label);
                  } })),
                  h("div", { key: "meta", className: "iwb-role-ref-meta" }, [
                    h("div", { key: "l", className: "iwb-role-ref-name-row" }, [
                      h("span", { key: "n", className: "iwb-ref-name", title: ref.label }, ref.label),
                      ref.primary ? h("span", { key: "p", className: "iwb-pill ok" }, "\u57FA\u51C6") : null
                    ]),
                    h("select", {
                      key: "r",
                      className: "iwb-input small iwb-role-ref-type-select",
                      value: ref.refRole || "\u53C2\u8003\u56FE",
                      disabled: selectedRole.status === "\u5DF2\u9501\u5B9A",
                      "aria-label": "\u53C2\u8003\u56FE\u7C7B\u578B\uFF1A" + (ref.label || ""),
                      title: "\u4FEE\u6539\u53C2\u8003\u56FE\u7C7B\u578B\uFF0C\u4F1A\u5F71\u54CD\u667A\u80FD\u9009\u56FE\u548C\u63D0\u793A\u8BCD\u7EA6\u675F",
                      onChange: function(e) {
                        setReferenceType(ref.id, e.target.value);
                      }
                    }, ROLE_REF_ROLE_OPTIONS.map(function(opt) {
                      return h("option", { key: opt, value: opt }, opt);
                    })),
                    h("div", { key: "a", className: "iwb-row iwb-role-ref-actions", style: { flexWrap: "wrap" } }, [
                      !ref.primary ? h("button", { key: "sp", type: "button", className: "iwb-btn tiny", onClick: function() {
                        setPrimary(ref.id);
                      } }, "\u8BBE\u4E3A\u57FA\u51C6") : null,
                      onAnalyzeReference ? h("button", {
                        key: "ai",
                        type: "button",
                        className: "iwb-btn tiny",
                        title: "\u7528 DSH \u89C6\u89C9\u6A21\u578B\u7406\u89E3\u8FD9\u5F20\u89D2\u8272\u53C2\u8003\u56FE",
                        onClick: function() {
                          onAnalyzeReference({ type: "role", roleId: selectedRole.id, refId: ref.id, name: selectedRole.name + " \xB7 " + ref.label, path });
                        }
                      }, "AI \u7406\u89E3") : null,
                      h("button", { key: "rm", type: "button", className: "iwb-btn tiny", onClick: function() {
                        removeReference(ref.id, ref.label);
                      } }, "\u79FB\u9664")
                    ])
                  ])
                ]);
              }))
            ]),
            h("section", { key: "generate", className: "iwb-role-section" }, [
              h("div", { key: "h", className: "iwb-section-head" }, [
                h("div", { key: "l", className: "iwb-section-head-left" }, [
                  roleSectionTitle("\u751F\u6210\u89D2\u8272\u53C2\u8003\u56FE", "generate")
                ])
              ]),
              promptExtraField(),
              h("div", { key: "buttons", className: "iwb-role-gen-actions" }, [
                h("button", {
                  key: "pt",
                  type: "button",
                  className: "iwb-btn small",
                  disabled: !!actionBusy || selectedRole.status === "\u5DF2\u9501\u5B9A",
                  title: "\u6309\u89D2\u8272\u8BBE\u5B9A\u751F\u6210\u6B63\u9762\u5934\u50CF / \u80F8\u50CF\u5E76\u52A0\u5165\u53C2\u8003\u56FE\uFF08\u4F1A\u8C03\u7528 " + providerLabel + " \u8BA1\u8D39\uFF09",
                  onClick: generatePortrait
                }, actionBusy === "portrait" ? "\u5934\u50CF\u751F\u6210\u4E2D\u2026" : "\u751F\u6210\u5934\u50CF"),
                h("button", {
                  key: "fb",
                  type: "button",
                  className: "iwb-btn small",
                  disabled: !!actionBusy || selectedRole.status === "\u5DF2\u9501\u5B9A",
                  title: "\u751F\u6210\u6B63\u9762\u5168\u8EAB\u7AD9\u59FF\u5E76\u52A0\u5165\u53C2\u8003\u56FE\uFF08\u4F1A\u8C03\u7528 " + providerLabel + " \u8BA1\u8D39\uFF09",
                  onClick: generateFullBody
                }, actionBusy === "fullBody" ? "\u5168\u8EAB\u56FE\u751F\u6210\u4E2D\u2026" : "\u751F\u6210\u5168\u8EAB\u56FE"),
                h("button", {
                  key: "ex",
                  type: "button",
                  className: "iwb-btn small",
                  disabled: !!actionBusy || selectedRole.status === "\u5DF2\u9501\u5B9A",
                  title: "\u751F\u6210 3\xD73 \u4E5D\u5BAB\u683C\u8868\u60C5\u5E76\u52A0\u5165\u53C2\u8003\u56FE\uFF08\u4F1A\u8C03\u7528 " + providerLabel + " \u8BA1\u8D39\uFF09",
                  onClick: generateExpression
                }, actionBusy === "expression" ? "\u8868\u60C5\u751F\u6210\u4E2D\u2026" : "\u751F\u6210\u8868\u60C5"),
                h("button", {
                  key: "tv",
                  type: "button",
                  className: "iwb-btn small",
                  disabled: !!actionBusy || selectedRole.status === "\u5DF2\u9501\u5B9A",
                  title: "\u751F\u6210\u6B63\u9762/\u4FA7\u9762/\u80CC\u9762\u5168\u8EAB\u4E0E\u8138\u90E8\u7279\u5199\u8F6C\u9762\u677F\u5E76\u52A0\u5165\u53C2\u8003\u56FE\uFF08\u4F1A\u8C03\u7528 " + providerLabel + " \u8BA1\u8D39\uFF09",
                  onClick: generateThreeView
                }, actionBusy === "threeView" ? "\u8F6C\u9762\u677F\u751F\u6210\u4E2D\u2026" : "\u751F\u6210\u8F6C\u9762\u677F"),
                roleJob && ["portrait", "fullBody", "threeView", "expression"].indexOf(roleJob.kind) >= 0 && roleJob.id ? h("button", { key: "cancel", type: "button", className: "iwb-btn small", onClick: cancelRoleJob }, "\u53D6\u6D88\u751F\u6210") : null
              ]),
              roleJob && ["portrait", "fullBody", "threeView", "expression"].indexOf(roleJob.kind) >= 0 ? h("div", { key: "job", className: "iwb-job-line" }, [
                h("span", { key: "s", className: "iwb-spinner" }),
                h("span", { key: "t" }, roleJob.stage || "\u751F\u6210\u4E2D\u2026")
              ]) : null,
              roleAssetPrompts.length ? h("details", { key: "auto-prompts", className: "iwb-role-prompt-view" }, [
                h("summary", { key: "s" }, "\u67E5\u770B\u81EA\u52A8\u63D0\u793A\u8BCD\uFF08\u5934\u50CF / \u5168\u8EAB\u56FE / \u8868\u60C5 / \u8F6C\u9762\u677F\uFF09"),
                h("div", { key: "list", className: "iwb-role-prompt-list" }, roleAssetPrompts.map(function(x) {
                  return h("div", { key: x.kind, className: "iwb-role-prompt-item" }, [
                    h("div", { key: "h", className: "iwb-role-prompt-head" }, [
                      h("b", { key: "l" }, x.label),
                      h("span", { key: "m" }, x.aspect + " \xB7 " + x.resolution)
                    ]),
                    h("p", { key: "p" }, x.prompt)
                  ]);
                })),
                h("div", { key: "note", className: "iwb-foot-hint" }, "\u5B9E\u9645\u53D1\u9001\u65F6\u8FD8\u4F1A\u81EA\u52A8\u9644\u5E26\u89D2\u8272\u7684\u56FA\u5B9A\u8BBE\u5B9A\uFF08\u5916\u89C2\u3001\u8138\u90E8\u3001\u53D1\u578B\u7B49\uFF09\uFF0C\u5E76\u6309\u300C\u8865\u5145\u8981\u6C42\u300D\u8FFD\u52A0\u3002")
              ]) : null,
              h("div", { key: "hint", className: "iwb-foot-hint" }, selectedRole.status === "\u5DF2\u9501\u5B9A" ? "\u89D2\u8272\u5DF2\u9501\u5B9A\uFF0C\u8BF7\u5728\u4E0B\u65B9\u300C\u7BA1\u7406\u4FE1\u606F\u300D\u6539\u56DE\u53EF\u7528\u6216\u8349\u7A3F\u540E\u518D\u751F\u6210" : "\u751F\u6210\u4F1A\u8C03\u7528 " + providerLabel + " \u5E76\u8BA1\u8D39\uFF1B\u81EA\u52A8\u5E26\u5165\u975E\u8BBE\u5B9A\u56FE\u53C2\u8003")
            ]),
            h("details", { key: "details", className: "iwb-role-advanced" }, [
              h("summary", { key: "s", className: "iwb-role-advanced-summary" }, ["\u89D2\u8272\u7EC6\u8282\uFF08\u89C6\u89C9\u951A\u70B9 / \u9501\u5B9A\u9879 / \u9ED8\u8BA4\u9020\u578B / \u4EBA\u8BBE\uFF09", roleTip("details", "\u89D2\u8272\u7EC6\u8282")]),
              h("div", { key: "body", className: "iwb-role-advanced-body" }, roleDetailsNode())
            ]),
            h("details", { key: "advanced", className: "iwb-role-advanced" }, [
              h("summary", { key: "s", className: "iwb-role-advanced-summary" }, ["\u4E00\u81F4\u6027\u6D4B\u8BD5 / \u7248\u672C\u8BB0\u5F55 / \u5220\u9664", roleTip("consistency", "\u4E00\u81F4\u6027\u6D4B\u8BD5\u4E0E\u7248\u672C")]),
              h("div", { key: "body", className: "iwb-role-advanced-body" }, [consistencyNode, versionsNode, dangerNode])
            ]),
            h("details", { key: "manage", className: "iwb-role-advanced" }, [
              h("summary", { key: "s", className: "iwb-role-advanced-summary" }, ["\u7BA1\u7406\u4FE1\u606F\uFF08\u72B6\u6001 / \u6807\u7B7E / \u522B\u540D / \u7248\u672C\u8BF4\u660E\uFF09", roleTip("manage", "\u7BA1\u7406\u4FE1\u606F")]),
              h("div", { key: "body", className: "iwb-role-advanced-body" }, roleManageNode())
            ]),
            rolePreviewNode()
          ]),
          h("div", { key: "ft", className: cx("iwb-prompt-footer", creating && "iwb-role-create-footer") }, [
            h("div", { key: "act", className: "iwb-gen-actions" }, creating ? [
              h("button", {
                key: "cancel",
                type: "button",
                className: "iwb-btn",
                onClick: function() {
                  setCreating(false);
                  setDraftRefs([]);
                  if (roles.length) selectRole(roles[0]);
                  else {
                    setSelectedId("");
                    setDraft(emptyRoleDraft());
                    setNote("");
                  }
                }
              }, "\u53D6\u6D88"),
              h("button", { key: "create-only", type: "button", className: "iwb-btn", disabled: saving || createRefBusy, onClick: function() {
                saveRole(null);
              } }, "\u4EC5\u521B\u5EFA"),
              h("button", {
                key: "create-gen",
                type: "button",
                className: "iwb-btn primary big",
                disabled: saving || createRefBusy,
                onClick: function() {
                  saveRole(createKind);
                }
              }, saving ? "\u751F\u6210\u4E2D\u2026" : "\u521B\u5EFA\u5E76\u751F\u6210" + createKindLabel)
            ] : [
              h("button", { key: "save", type: "button", className: "iwb-btn primary big", disabled: saving, onClick: function() {
                saveRole();
              } }, saving ? "\u4FDD\u5B58\u4E2D\u2026" : "\u4FDD\u5B58\u4FEE\u6539")
            ]),
            h("div", { key: "hint", className: "iwb-foot-hint" }, creating ? "\u53C2\u8003\u56FE\u4F1A\u968F\u89D2\u8272\u521B\u5EFA\u4E00\u8D77\u4FDD\u5B58\uFF1B\u751F\u6210\u4F1A\u5E26\u5165\u53C2\u8003\u56FE\uFF08\u5982\u5DF2\u4E0A\u4F20\uFF09\u5E76\u8C03\u7528 " + providerLabel + " \u8BA1\u8D39" : deleteArmed ? "\u518D\u6B21\u70B9\u51FB\u300C\u786E\u8BA4\u5220\u9664\u300D\u5C06\u628A\u89D2\u8272\u79FB\u5165\u56DE\u6536\u7AD9" : "\u4FDD\u5B58\u4F1A\u751F\u6210\u65B0\u7248\u672C\uFF1B\u7248\u672C\u5BF9\u6BD4\u3001\u56DE\u6EDA\u548C\u5220\u9664\u5728\u300C\u4E00\u81F4\u6027\u6D4B\u8BD5 / \u7248\u672C\u8BB0\u5F55 / \u5220\u9664\u300D\u4E2D")
          ])
        ])
      ]),
      compare ? h("div", {
        key: "compare-modal",
        className: "iwb-modal-overlay",
        onMouseDown: function(e) {
          if (e.target === e.currentTarget) setCompare(null);
        }
      }, h("div", { className: "iwb-modal", ref: compareDialogRef, tabIndex: -1, role: "dialog", "aria-modal": true, "aria-labelledby": "iwb-compare-title" }, [
        h("div", { key: "head", className: "iwb-modal-head" }, [
          h("div", { key: "t" }, [
            h("div", { key: "a", id: "iwb-compare-title", className: "iwb-modal-title" }, "\u7248\u672C\u5BF9\u6BD4"),
            h("div", { key: "b", className: "iwb-modal-sub" }, compare.version + " \u2192 \u5F53\u524D\u7248\u672C" + (selectedRole ? " " + latestVersion : ""))
          ]),
          h("button", { key: "x", type: "button", className: "iwb-icon-btn", "aria-label": "\u5173\u95ED\u7248\u672C\u5BF9\u6BD4", onClick: function() {
            setCompare(null);
          }, title: "\u5173\u95ED" }, h(Icon, { name: "x", size: 18 }))
        ]),
        h("div", { key: "body", className: "iwb-modal-body" }, (function() {
          if (!selectedRole) return null;
          const fields = [["name", "\u540D\u79F0"], ["status", "\u72B6\u6001"], ["appearance", "\u5916\u89C2\u63CF\u8FF0"], ["face", "\u8138\u578B / \u4E94\u5B98"], ["hair", "\u53D1\u578B / \u53D1\u8272"], ["eyes", "\u773C\u775B"], ["body", "\u4F53\u578B"], ["signature", "\u6807\u5FD7\u7279\u5F81"], ["locks", "\u9501\u5B9A\u9879"], ["fixed", "\u56FA\u5B9A\u7279\u5F81"], ["negative", "\u8D1F\u9762\u7EA6\u675F"], ["defaultOutfit", "\u9ED8\u8BA4\u670D\u9970"], ["defaultOutfitId", "\u5173\u8054\u670D\u9970 ID"], ["hairVariants", "\u53D1\u578B\u53D8\u4F53"], ["situational", "\u60C5\u5883\u7A7F\u642D"], ["persona", "\u4EBA\u8BBE"]];
          const rows = [];
          for (const [k, label] of fields) {
            const before = String(compare.snapshot[k] || "");
            const now = String(selectedRole[k] || "");
            if (before !== now) rows.push({ label, before, now });
          }
          const oldRefs = Array.isArray(compare.snapshot.refs) ? compare.snapshot.refs : [];
          const newRefs = Array.isArray(selectedRole.refs) ? selectedRole.refs : [];
          if (oldRefs.length !== newRefs.length) rows.push({ label: "\u53C2\u8003\u56FE\u6570\u91CF", before: String(oldRefs.length), now: String(newRefs.length) });
          if (rows.length === 0) return h("div", { key: "same", className: "iwb-empty" }, [h("div", { key: "a" }, "\u8FD9\u4E2A\u7248\u672C\u4E0E\u5F53\u524D\u7248\u672C\u6CA1\u6709\u5DEE\u5F02"), h("div", { key: "b", className: "iwb-empty-sub" }, "\u53EF\u4EE5\u7EE7\u7EED\u4FEE\u6539\u6216\u56DE\u6EDA\u5230\u5176\u4ED6\u7248\u672C")]);
          return h("div", { key: "diffs", style: { display: "flex", flexDirection: "column", gap: "8px" } }, rows.map(function(r, i) {
            return h("div", { key: i, className: "iwb-version-row", style: { alignItems: "flex-start" } }, [
              h("div", { key: "m", style: { flex: 1, minWidth: 0 } }, [
                h("div", { key: "l", className: "iwb-version-note" }, r.label),
                h("div", { key: "o", className: "iwb-foot-hint", style: { whiteSpace: "pre-wrap" } }, "\u65E7\uFF1A" + (r.before || "\uFF08\u7A7A\uFF09")),
                h("div", { key: "n", className: "iwb-foot-hint", style: { whiteSpace: "pre-wrap", color: "var(--iwb-text)" } }, "\u65B0\uFF1A" + (r.now || "\uFF08\u7A7A\uFF09"))
              ])
            ]);
          }));
        })())
      ])) : null,
      trashOpen ? h("div", {
        key: "trash-modal",
        className: "iwb-modal-overlay",
        onMouseDown: function(e) {
          if (e.target === e.currentTarget) setTrashOpen(false);
        }
      }, h("div", { className: "iwb-modal", ref: trashDialogRef, tabIndex: -1, role: "dialog", "aria-modal": true, "aria-labelledby": "iwb-trash-title" }, [
        h("div", { key: "head", className: "iwb-modal-head" }, [
          h("div", { key: "t" }, [
            h("div", { key: "a", id: "iwb-trash-title", className: "iwb-modal-title" }, "\u89D2\u8272\u56DE\u6536\u7AD9"),
            h("div", { key: "b", className: "iwb-modal-sub" }, "\u5220\u9664\u7684\u89D2\u8272\u4F1A\u4FDD\u5B58\u5728 workbench/.trash/roles\uFF0C\u53EF\u5728\u8FD9\u91CC\u6062\u590D")
          ]),
          h("button", { key: "x", type: "button", className: "iwb-icon-btn", "aria-label": "\u5173\u95ED\u89D2\u8272\u56DE\u6536\u7AD9", onClick: function() {
            setTrashOpen(false);
          }, title: "\u5173\u95ED" }, h(Icon, { name: "x", size: 18 }))
        ]),
        h("div", { key: "body", className: "iwb-modal-body" }, trashLoading ? h("div", { key: "l", className: "iwb-modal-loading" }, "\u8BFB\u53D6\u56DE\u6536\u7AD9\u4E2D\u2026") : trashItems.length === 0 ? h("div", { key: "e", className: "iwb-empty" }, [
          h("div", { key: "a" }, "\u56DE\u6536\u7AD9\u662F\u7A7A\u7684"),
          h("div", { key: "b", className: "iwb-empty-sub" }, "\u5220\u9664\u89D2\u8272\u540E\u4F1A\u51FA\u73B0\u5728\u8FD9\u91CC")
        ]) : h("div", { key: "list", className: "iwb-row", style: { flexDirection: "column", alignItems: "stretch", gap: "8px" } }, trashItems.map(function(item) {
          return h("div", { key: item.trashId, className: "iwb-version-row" }, [
            h("div", { key: "m", style: { flex: 1, minWidth: 0 } }, [
              h("div", { key: "n", className: "iwb-version-note" }, item.name + " \xB7 " + item.status + " \xB7 " + item.refs + " \u5F20\u53C2\u8003\u56FE"),
              h("div", { key: "t", className: "iwb-version-time" }, "\u5220\u9664\u4E8E " + formatTime(item.deletedAt))
            ]),
            h("button", {
              key: "r",
              type: "button",
              className: "iwb-btn tiny",
              disabled: !!trashBusy,
              onClick: function() {
                restoreFromTrash(item);
              }
            }, trashBusy === item.trashId ? "\u6062\u590D\u4E2D\u2026" : "\u6062\u590D")
          ]);
        })))
      ])) : null
    ]),
    h(GenerateConfirmModal, {
      key: "role-confirm",
      request: genConfirm.request,
      busy: genConfirm.busy,
      error: genConfirm.error,
      onCancel: genConfirm.cancel,
      onConfirm: genConfirm.confirm
    })
  ]);
}

// src/client/workbench/RoleWorkspaceConsistencyActions.js
function createRoleWorkspaceConsistencyActions(ctx) {
  const { actionBusy, consistencyDrafts, consistencyNote, consistencyScenes, consistencyScore, genConfirm, providerLabel, refreshRoleData, runRoleJobFlow, selectedRole, setActionBusy, setConsistencyDrafts, setNote, toast } = ctx;
  function parseConsistencyScenes() {
    return String(consistencyScenes || "").split(/\r?\n/).map(function(x) {
      return x.trim();
    }).filter(Boolean).slice(0, 3);
  }
  function consistencyAdviceFor(problems) {
    const set = new Set(Array.isArray(problems) ? problems : []);
    const out = [];
    if (set.has("\u8138\u578B\u6F02\u79FB") || set.has("\u4E94\u5B98\u53D8\u5316")) out.push("\u8865\u5145\u300C\u8138\u578B / \u4E94\u5B98\u300D\u951A\u70B9\u5E76\u52FE\u9009\u9501\u5B9A\uFF0C\u4F18\u5148\u7528\u5934\u50CF\u4F5C\u4E3A\u4E3B\u53C2\u8003\u56FE");
    if (set.has("\u53D1\u578B\u53D8\u5316")) out.push("\u8865\u5145\u300C\u53D1\u578B / \u53D1\u8272\u300D\u951A\u70B9\uFF08\u957F\u5EA6\u3001\u5218\u6D77\u3001\u53D1\u8272\u3001\u53D1\u9970\uFF09\u5E76\u52FE\u9009\u9501\u5B9A");
    if (set.has("\u670D\u88C5\u53D8\u5316")) out.push("\u8865\u5145\u9ED8\u8BA4\u670D\u9970\u6216\u5173\u8054\u670D\u9970\u7D20\u6750\uFF0C\u5E76\u4FDD\u7559\u5168\u8EAB\u56FE\u4F5C\u4E3A\u670D\u88C5\u53C2\u8003\uFF1B\u6362\u88C5\u6A21\u5F0F\u4F1A\u5FFD\u7565\u9ED8\u8BA4\u670D\u9970");
    if (set.has("\u4F53\u578B\u53D8\u5316")) out.push("\u8865\u5145\u300C\u4F53\u578B\u300D\u951A\u70B9\u5E76\u52FE\u9009\u9501\u5B9A\uFF0C\u4FDD\u7559\u5168\u8EAB\u53C2\u8003\u56FE");
    if (set.has("\u914D\u9970\u53D8\u5316")) out.push("\u5C06\u5173\u952E\u914D\u9970\u5199\u5165\u300C\u6807\u5FD7\u7279\u5F81\u300D\u5E76\u52FE\u9009\u9501\u5B9A\uFF0C\u907F\u514D\u6A21\u578B\u81EA\u884C\u589E\u5220");
    if (set.has("\u573A\u666F\u4E32\u6270")) out.push("\u51CF\u5C11\u8F6C\u9762\u677F / \u8868\u60C5\u56FE\u4E92\u76F8\u53C2\u8003\uFF0C\u53EA\u4F7F\u7528\u5934\u50CF / \u5168\u8EAB\u56FE / \u4E0A\u4F20\u56FE");
    if (set.has("\u5176\u4ED6")) out.push("\u4FEE\u6539\u8BE5\u573A\u666F\u63CF\u8FF0\u540E\u70B9\u51FB\u300C\u91CD\u8DD1\u672C\u573A\u666F\u300D\u9A8C\u8BC1");
    return out;
  }
  function consistencyDraftOf(result, index) {
    const key = result && result.historyId || "idx-" + index;
    const draft = consistencyDrafts[key] || {};
    return {
      key,
      score: draft.score !== void 0 ? draft.score : result && result.score !== null && result.score !== void 0 ? String(result.score) : "",
      problems: draft.problems !== void 0 ? draft.problems : result && Array.isArray(result.problems) ? result.problems : [],
      note: draft.note !== void 0 ? draft.note : result && result.note || ""
    };
  }
  function updateConsistencyDraft(key, patch) {
    setConsistencyDrafts(function(prev) {
      return Object.assign({}, prev, { [key]: Object.assign({}, prev[key] || {}, patch) });
    });
  }
  async function saveConsistencyResult(index, key, patch) {
    if (!selectedRole) return;
    const roleId = selectedRole.id;
    try {
      const res = await apiPost("/roles/" + encodeURIComponent(roleId) + "/consistency/result", Object.assign({ index }, patch));
      if (res && res.role) await refreshRoleData(res.role);
      setConsistencyDrafts(function(prev) {
        if (!Object.prototype.hasOwnProperty.call(prev, key)) return prev;
        const next = Object.assign({}, prev);
        delete next[key];
        return next;
      });
    } catch (e) {
      toast("\u4FDD\u5B58\u6D4B\u8BD5\u8BC4\u5206\u5931\u8D25\uFF1A" + String(e && e.message || e), "error");
    }
  }
  async function requestConsistencyRun(scenes, merge) {
    if (!selectedRole || actionBusy) return;
    if (selectedRole.refs.length === 0) {
      toast("\u5148\u6DFB\u52A0\u81F3\u5C11\u4E00\u5F20\u53C2\u8003\u56FE", "error");
      return;
    }
    const roleId = selectedRole.id;
    const body = { merge: !!merge, sessionId: resolveActiveSessionId() };
    if (Array.isArray(scenes) && scenes.length) body.prompts = scenes;
    try {
      const previewRes = await apiPost("/roles/" + encodeURIComponent(roleId) + "/consistency/preview", body);
      if (!previewRes || !previewRes.confirmToken) throw new Error("\u63A5\u53E3\u6CA1\u6709\u8FD4\u56DE\u786E\u8BA4\u4EE4\u724C");
      const preview = previewRes.preview || {};
      const testCount = preview.count || 2;
      const versionLabel = preview.roleVersion ? " \xB7 \u7248\u672C " + preview.roleVersion : "";
      genConfirm.open({
        title: merge ? "\u786E\u8BA4\u91CD\u65B0\u751F\u6210\u6D4B\u8BD5\u573A\u666F" : "\u786E\u8BA4\u4E00\u81F4\u6027\u6D4B\u8BD5",
        subtitle: "\u89D2\u8272\u300C" + (preview.roleName || selectedRole.name || "") + "\u300D" + versionLabel + " \xB7 \u5C06" + (merge ? "\u91CD\u65B0\u751F\u6210 " : "\u751F\u6210 ") + testCount + " \u5F20\u6D4B\u8BD5\u56FE",
        preview,
        budget: previewRes.budget || null,
        confirmToken: previewRes.confirmToken,
        confirmLabel: merge ? "\u786E\u8BA4\u91CD\u65B0\u751F\u6210" : "\u786E\u8BA4\u751F\u6210 " + testCount + " \u5F20",
        note: "\u786E\u8BA4\u540E\u4F1A\u8C03\u7528 " + providerLabel + " \u751F\u6210\u6D4B\u8BD5\u56FE\u5E76\u53EF\u80FD\u4EA7\u751F\u8D39\u7528\u3002",
        onConfirm: async function(token, opts) {
          const started = await apiPost("/roles/" + encodeURIComponent(roleId) + "/consistency", { confirmToken: token, sessionId: resolveActiveSessionId(), budgetOverride: !!(opts && opts.budgetOverride) });
          if (!started || !started.jobId) throw new Error("\u63A5\u53E3\u6CA1\u6709\u8FD4\u56DE\u4EFB\u52A1 ID");
          writeStoredJob(sessionJobKey(ACTIVE_ROLE_JOB_KEY, resolveActiveSessionId()), { jobId: started.jobId, kind: "consistency", roleId, savedAt: Date.now() });
          setActionBusy("consistency");
          runRoleJobFlow(started.jobId, "consistency", roleId, merge ? "\u6D4B\u8BD5\u573A\u666F\u5DF2\u91CD\u65B0\u751F\u6210\uFF0C\u8BF7\u68C0\u67E5\u5E76\u8BC4\u5206" : "\u4E00\u81F4\u6027\u6D4B\u8BD5\u56FE\u5DF2\u751F\u6210\uFF0C\u8BF7\u68C0\u67E5\u5E76\u8BC4\u5206");
          return started;
        }
      });
    } catch (e) {
      toast("\u51C6\u5907\u4E00\u81F4\u6027\u6D4B\u8BD5\u5931\u8D25\uFF1A" + String(e && e.message || e), "error");
    }
  }
  function runConsistency() {
    return requestConsistencyRun(parseConsistencyScenes(), false);
  }
  function rerunConsistencyScene(scene) {
    const prompts = [String(scene || "").trim()].filter(Boolean);
    if (!prompts.length) return;
    return requestConsistencyRun(prompts, true);
  }
  function rerunFailedOrLow() {
    const c = selectedRole && selectedRole.consistency;
    const prompts = [];
    for (const r of c && Array.isArray(c.results) ? c.results : []) {
      const score = r && r.score !== null && r.score !== void 0 && Number.isFinite(Number(r.score)) ? Number(r.score) : null;
      if (!r || !r.prompt) continue;
      if (r.status !== "done" || !r.historyId || score !== null && score < 60) {
        if (!prompts.includes(r.prompt)) prompts.push(r.prompt);
      }
    }
    if (!prompts.length) {
      toast("\u6CA1\u6709\u5931\u8D25\u6216\u4F4E\u4E8E 60 \u5206\u7684\u573A\u666F", "info");
      return;
    }
    return requestConsistencyRun(prompts.slice(0, 3), true);
  }
  async function saveConsistency(status) {
    if (!selectedRole || actionBusy) return;
    const scoreNum = Math.max(0, Math.min(100, Number(consistencyScore) || 0));
    setActionBusy("score");
    try {
      const res = await apiPost("/roles/" + encodeURIComponent(selectedRole.id) + "/consistency/score", {
        status,
        score: scoreNum,
        note: String(consistencyNote || "").trim()
      });
      await refreshRoleData(res.role);
      toast(status === "passed" ? "\u5DF2\u6807\u8BB0\u4E00\u81F4\u6027\u901A\u8FC7" : "\u5DF2\u6807\u8BB0\u4E00\u81F4\u6027\u672A\u901A\u8FC7", "success");
    } catch (e) {
      toast("\u4FDD\u5B58\u8BC4\u5206\u5931\u8D25\uFF1A" + String(e && e.message || e), "error");
    } finally {
      setActionBusy("");
    }
  }
  async function rollback(version) {
    if (!selectedRole) return;
    try {
      const res = await apiPost("/roles/" + encodeURIComponent(selectedRole.id) + "/rollback", { version });
      await refreshRoleData(res.role);
      setNote("");
      toast("\u5DF2\u56DE\u6EDA\u5230 " + version + "\uFF08\u4F1A\u751F\u6210\u4E00\u4E2A\u65B0\u7248\u672C\u5FEB\u7167\uFF09", "success");
    } catch (e) {
      toast("\u56DE\u6EDA\u5931\u8D25\uFF1A" + String(e && e.message || e), "error");
    }
  }
  return { parseConsistencyScenes, consistencyAdviceFor, consistencyDraftOf, updateConsistencyDraft, saveConsistencyResult, requestConsistencyRun, runConsistency, rerunConsistencyScene, rerunFailedOrLow, saveConsistency, rollback };
}

// src/client/workbench/RoleWorkspaceReferenceActions.js
function createRoleWorkspaceReferenceActions(ctx) {
  const { actionBusy, applyRoleToList, filter, loadRoleList, onRoleMutation, refBusy, refreshRoleData, requestRoleGeneration, roleMountedRef, rolePromptExtra, selectedRole, setActionBusy, setCompare, setCreating, setRefBusy, setRoleTotal, setSelectedRole, setTrashBusy, setTrashItems, setTrashLoading, setTrashOpen, toast, trashBusy, uploadRefRole } = ctx;
  async function toggleFavorite(role, ev) {
    if (ev && ev.stopPropagation) ev.stopPropagation();
    try {
      const res = await apiPost("/roles/" + encodeURIComponent(role.id) + "/favorite", { favorite: !role.favorite });
      const updated = res && res.role ? res.role : Object.assign({}, role, { favorite: !role.favorite });
      if (selectedRole && selectedRole.id === role.id) setSelectedRole(updated);
      applyRoleToList(updated);
      if (filter === "favorite" && !updated.favorite) await loadRoleList({ keepCount: true });
    } catch (e) {
      toast("\u64CD\u4F5C\u5931\u8D25\uFF1A" + String(e && e.message || e), "error");
    }
  }
  async function addReferenceFile(file) {
    if (!file || !selectedRole || refBusy) return;
    if (!/^image\//.test(file.type)) {
      toast("\u53EA\u652F\u6301\u56FE\u7247\u6587\u4EF6", "error");
      return;
    }
    if (file.size > 30 * 1024 * 1024) {
      toast("\u5355\u5F20\u56FE\u7247\u4E0D\u80FD\u8D85\u8FC7 30MB", "error");
      return;
    }
    setRefBusy(true);
    try {
      const dataUrl = await prepareReferenceDataUrl(file);
      const res = await apiPost("/roles/" + encodeURIComponent(selectedRole.id) + "/refs", {
        dataUrl,
        name: file.name,
        refRole: ROLE_REF_ROLE_OPTIONS.indexOf(uploadRefRole) >= 0 ? uploadRefRole : "\u53C2\u8003\u56FE",
        primary: false
      });
      await refreshRoleData(res.role);
      toast("\u5DF2\u6DFB\u52A0\u53C2\u8003\u56FE\uFF1A" + res.role.refs[res.role.refs.length - 1].label, "success");
    } catch (e) {
      toast("\u6DFB\u52A0\u53C2\u8003\u56FE\u5931\u8D25\uFF1A" + String(e && e.message || e), "error");
    } finally {
      setRefBusy(false);
    }
  }
  async function setPrimary(refId) {
    if (!selectedRole) return;
    try {
      const res = await apiPost("/roles/" + encodeURIComponent(selectedRole.id) + "/refs/" + encodeURIComponent(refId) + "/primary", {});
      if (res && res.role) await refreshRoleData(res.role);
      toast("\u5DF2\u8BBE\u4E3A\u89D2\u8272\u57FA\u51C6", "success");
    } catch (e) {
      toast("\u8BBE\u7F6E\u5931\u8D25\uFF1A" + String(e && e.message || e), "error");
    }
  }
  async function setReferenceType(refId, refRole) {
    if (!selectedRole || selectedRole.status === "\u5DF2\u9501\u5B9A") return;
    try {
      const res = await apiPatch("/roles/" + encodeURIComponent(selectedRole.id) + "/refs/" + encodeURIComponent(refId), {
        refRole,
        note: "\u4FEE\u6539\u53C2\u8003\u56FE\u7C7B\u578B\uFF1A" + (refRole || "\u53C2\u8003\u56FE")
      });
      if (res && res.role) await refreshRoleData(res.role);
      toast("\u5DF2\u66F4\u65B0\u53C2\u8003\u56FE\u7C7B\u578B\uFF1A" + (refRole || "\u53C2\u8003\u56FE"), "success");
    } catch (e) {
      toast("\u4FEE\u6539\u53C2\u8003\u56FE\u7C7B\u578B\u5931\u8D25\uFF1A" + String(e && e.message || e), "error");
    }
  }
  async function adoptHistoryBaseline(historyId, opts) {
    if (!selectedRole || !historyId || actionBusy) return;
    if (selectedRole.status === "\u5DF2\u9501\u5B9A") {
      toast("\u89D2\u8272\u5DF2\u9501\u5B9A\uFF0C\u89E3\u9501\u540E\u624D\u80FD\u4FEE\u6539\u57FA\u51C6", "error");
      return;
    }
    const o = opts || {};
    const defaults = baselineDefaultsForPrompt(o.prompt, o.mode);
    setActionBusy("baseline");
    try {
      const res = await apiPost("/roles/" + encodeURIComponent(selectedRole.id) + "/refs/from-history", {
        historyId,
        index: 0,
        name: o.label || defaults.label,
        label: o.label || defaults.label,
        refRole: o.refRole || defaults.refRole,
        primary: true,
        source: o.source || "consistency",
        note: o.note || "\u91C7\u7EB3\u4E3A\u89D2\u8272\u57FA\u51C6"
      });
      if (res && res.role) await refreshRoleData(res.role);
      toast("\u5DF2\u91C7\u7EB3\u4E3A\u65B0\u57FA\u51C6\uFF0C\u540E\u7EED\u751F\u6210\u4F1A\u4F18\u5148\u53C2\u8003\u8FD9\u5F20\u56FE", "success");
    } catch (e) {
      toast("\u8BBE\u4E3A\u89D2\u8272\u57FA\u51C6\u5931\u8D25\uFF1A" + String(e && e.message || e), "error");
    } finally {
      if (roleMountedRef.current) setActionBusy("");
    }
  }
  function adoptBestConsistencyBaseline(c) {
    const results = c && Array.isArray(c.results) ? c.results.filter(function(r) {
      return r && r.historyId;
    }) : [];
    if (!results.length) {
      toast("\u8FD8\u6CA1\u6709\u53EF\u91C7\u7EB3\u7684\u4E00\u81F4\u6027\u6D4B\u8BD5\u7ED3\u679C", "info");
      return;
    }
    const sorted = results.slice().sort(function(a, b) {
      const sa = Number.isFinite(Number(a.score)) ? Number(a.score) : -1;
      const sb = Number.isFinite(Number(b.score)) ? Number(b.score) : -1;
      return sb - sa;
    });
    const best = sorted[0];
    adoptHistoryBaseline(best.historyId, {
      prompt: best.prompt,
      source: "consistency",
      note: "\u4E00\u81F4\u6027\u6D4B\u8BD5\u901A\u8FC7\uFF0C\u91C7\u7EB3\u6700\u4F73\u7ED3\u679C\u4E3A\u57FA\u51C6"
    });
  }
  async function removeReference(refId, label) {
    if (!selectedRole) return;
    try {
      const res = await apiDelete("/roles/" + encodeURIComponent(selectedRole.id) + "/refs/" + encodeURIComponent(refId));
      if (res && res.role) await refreshRoleData(res.role);
      toast("\u5DF2\u79FB\u9664\u53C2\u8003\u56FE\uFF1A" + (label || refId), "success");
    } catch (e) {
      toast("\u79FB\u9664\u5931\u8D25\uFF1A" + String(e && e.message || e), "error");
    }
  }
  async function compareVersion(version) {
    if (!selectedRole) return;
    try {
      const res = await apiGet("/roles/" + encodeURIComponent(selectedRole.id) + "/versions/" + encodeURIComponent(version));
      setCompare({ version, snapshot: res.snapshot || {} });
    } catch (e) {
      toast("\u8BFB\u53D6\u7248\u672C\u5931\u8D25\uFF1A" + String(e && e.message || e), "error");
    }
  }
  async function loadTrash() {
    setTrashLoading(true);
    try {
      const res = await apiGet("/roles/trash");
      setTrashItems(Array.isArray(res.items) ? res.items : []);
    } catch (e) {
      toast("\u8BFB\u53D6\u56DE\u6536\u7AD9\u5931\u8D25\uFF1A" + String(e && e.message || e), "error");
    } finally {
      setTrashLoading(false);
    }
  }
  function openTrash() {
    setTrashOpen(true);
    loadTrash();
  }
  async function restoreFromTrash(item) {
    if (!item || trashBusy) return;
    setTrashBusy(item.trashId);
    try {
      const res = await apiPost("/roles/trash/" + encodeURIComponent(item.trashId) + "/restore", {});
      setCreating(false);
      if (res && res.role) {
        await refreshRoleData(res.role);
        setRoleTotal(function(n) {
          return n + 1;
        });
        if (onRoleMutation) onRoleMutation({ role: res.role, created: true });
      } else {
        await loadRoleList({ keepCount: true });
      }
      toast("\u5DF2\u6062\u590D\u89D2\u8272\u300C" + (res.role && res.role.name || item.name) + "\u300D", "success");
      await loadTrash();
    } catch (e) {
      toast("\u6062\u590D\u5931\u8D25\uFF1A" + String(e && e.message || e), "error");
    } finally {
      setTrashBusy("");
    }
  }
  function generatePortrait() {
    return requestRoleGeneration("portrait", selectedRole && selectedRole.id, rolePromptExtra, { successMessage: "\u5934\u50CF\u5DF2\u751F\u6210\u5E76\u52A0\u5165\u53C2\u8003\u56FE" });
  }
  function generateFullBody() {
    return requestRoleGeneration("fullBody", selectedRole && selectedRole.id, rolePromptExtra, { successMessage: "\u5168\u8EAB\u56FE\u5DF2\u751F\u6210\u5E76\u52A0\u5165\u53C2\u8003\u56FE" });
  }
  function generateThreeView() {
    return requestRoleGeneration("threeView", selectedRole && selectedRole.id, rolePromptExtra, { successMessage: "\u8F6C\u9762\u677F\u5DF2\u751F\u6210\u5E76\u52A0\u5165\u53C2\u8003\u56FE" });
  }
  function generateExpression() {
    return requestRoleGeneration("expression", selectedRole && selectedRole.id, rolePromptExtra, { successMessage: "\u8868\u60C5\u5DF2\u751F\u6210\u5E76\u52A0\u5165\u53C2\u8003\u56FE" });
  }
  return { toggleFavorite, addReferenceFile, setPrimary, setReferenceType, adoptHistoryBaseline, adoptBestConsistencyBaseline, removeReference, compareVersion, loadTrash, openTrash, restoreFromTrash, generatePortrait, generateFullBody, generateThreeView, generateExpression };
}

// src/client/workbench/RoleWorkspaceCoreActions.js
function createRoleWorkspaceCoreActions(ctx) {
  const { actionBusy, assistInfo, createGen, createGenTouched, createRefBusy, creating, deleteArmed, draft, draftRefs, filter, genConfirm, note, onRoleMutation, providerLabel, roleAssistBusy, roleJob, roleListAbortRef, roleListSeqRef, roleMoreBusy, roleMountedRef, rolePollTokenRef, rolePromptExtra, roles, saving, search, selectedId, selectedRole, setActionBusy, setCreateGen, setCreateGenTouched, setCreateRefBusy, setCreating, setDeleteArmed, setDraft, setDraftRefs, setNote, setPreviewBusy, setRoleAssistBusy, setRoleAssistNote, setRoleJob, setRoleListBusy, setRoleMoreBusy, setRolePreview, setRolePromptExtra, setRoleTotal, setRoles, setSaving, setSelectedId, setSelectedRole, toast } = ctx;
  async function loadRoleList(options) {
    const opts = options || {};
    const append = !!opts.append;
    const limit = append ? 40 : opts.keepCount ? Math.max(40, roles.length) : 40;
    const offset = append ? roles.length : 0;
    let url = "/roles?summary=1&limit=" + limit + "&offset=" + offset;
    const q = String(search || "").trim();
    if (q) url += "&query=" + encodeURIComponent(q);
    if (filter === "favorite") url += "&favorite=1";
    let seq = roleListSeqRef.current;
    let ctrl = roleListAbortRef.current;
    if (!append) {
      seq = ++roleListSeqRef.current;
      if (roleListAbortRef.current) {
        try {
          roleListAbortRef.current.abort();
        } catch (e) {
        }
      }
      ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
      roleListAbortRef.current = ctrl;
      setRoleListBusy(true);
    } else {
      if (roleMoreBusy) return [];
      setRoleMoreBusy(true);
      if (!ctrl && typeof AbortController !== "undefined") {
        ctrl = new AbortController();
        roleListAbortRef.current = ctrl;
      }
    }
    if (!append) setRoleMoreBusy(false);
    try {
      const res = await apiGet(url, ctrl ? { signal: ctrl.signal } : void 0);
      if (seq !== roleListSeqRef.current || !roleMountedRef.current) return [];
      const items = res && Array.isArray(res.roles) ? res.roles : [];
      setRoleTotal(Number(res && res.total) || 0);
      setRoles(function(prev) {
        if (!append) return items;
        const seen = new Set(prev.map(function(x) {
          return x.id;
        }));
        return prev.concat(items.filter(function(x) {
          return !seen.has(x.id);
        }));
      });
      return items;
    } catch (e) {
      if (isAbortError(e) || seq !== roleListSeqRef.current || !roleMountedRef.current) return [];
      toast("\u8BFB\u53D6\u89D2\u8272\u5E93\u5931\u8D25\uFF1A" + String(e && e.message || e), "error");
      return [];
    } finally {
      if (roleMountedRef.current) {
        if (append) setRoleMoreBusy(false);
        else if (seq === roleListSeqRef.current) setRoleListBusy(false);
      }
    }
  }
  function applyRoleToList(role, deletedId, created) {
    if (deletedId) {
      setRoles(function(prev) {
        return prev.filter(function(r) {
          return r.id !== deletedId;
        });
      });
      if (onRoleMutation) onRoleMutation({ deletedId });
      return;
    }
    if (!role) return;
    const summary = roleSummaryOf(role);
    setRoles(function(prev) {
      const index = prev.findIndex(function(r) {
        return r.id === summary.id;
      });
      if (index < 0) return [summary].concat(prev);
      const next = prev.slice();
      next[index] = Object.assign({}, prev[index], summary);
      return next;
    });
    if (onRoleMutation) onRoleMutation({ role, created: !!created });
  }
  async function refreshRoleData(role) {
    if (role) {
      setSelectedRole(role);
      setSelectedId(role.id);
      setDraft(roleToDraft(role));
      setNote("");
      applyRoleToList(role);
    }
    if (search || filter !== "all") await loadRoleList({ keepCount: true });
  }
  function updateDraft(key, value) {
    setDraft(function(prev) {
      return Object.assign({}, prev, { [key]: value });
    });
  }
  function toggleRoleLock(key) {
    setDraft(function(prev) {
      const current = normalizeLocksClient(prev.locks);
      const next = current.indexOf(key) >= 0 ? current.filter(function(k) {
        return k !== key;
      }) : current.concat([key]);
      return Object.assign({}, prev, { locks: normalizeLocksClient(next) });
    });
  }
  function applyRoleAssistFields(fields) {
    if (!fields || typeof fields !== "object") return;
    const allowed = ["appearance", "face", "hair", "eyes", "body", "signature", "defaultOutfit"];
    setDraft(function(prev) {
      const next = Object.assign({}, prev);
      allowed.forEach(function(key) {
        if (typeof fields[key] === "string" && fields[key].trim()) next[key] = fields[key].trim();
      });
      if (typeof fields.defaultOutfit === "string" && fields.defaultOutfit.trim()) next.defaultOutfitId = "";
      return next;
    });
  }
  async function runRoleAssist(action, focus) {
    if (roleAssistBusy) return;
    if (!assistInfo.available) {
      toast("DSH \u5F53\u524D\u6CA1\u6709\u53EF\u7528\u7684\u5BF9\u8BDD\u6A21\u578B\uFF0C\u8BF7\u5148\u5728 DSH \u4E2D\u9009\u62E9\u6A21\u578B", "error");
      return;
    }
    if (!creating && selectedRole && selectedRole.status === "\u5DF2\u9501\u5B9A") {
      toast("\u89D2\u8272\u5DF2\u9501\u5B9A\uFF0C\u89E3\u9501\u540E\u624D\u80FD\u4F7F\u7528 AI \u4FEE\u6539\u8BBE\u5B9A", "error");
      return;
    }
    if (action === "extract" && !assistInfo.visionAvailable) {
      toast(assistInfo.visionReason || "\u5F53\u524D\u5BF9\u8BDD\u6A21\u578B\u4E0D\u652F\u6301\u56FE\u7247\u8F93\u5165\uFF0C\u8BF7\u5728 DSH \u5207\u6362\u5230\u652F\u6301\u89C6\u89C9\u7684\u6A21\u578B", "error");
      return;
    }
    const hasSeed = ["name", "appearance", "face", "hair", "eyes", "body", "signature", "persona"].some(function(key) {
      return String(draft[key] || "").trim() !== "";
    });
    if (action === "refine" && !hasSeed) {
      toast("\u5148\u5199\u4E00\u53E5\u89D2\u8272\u63CF\u8FF0\u6216\u586B\u5199\u89D2\u8272\u540D\u79F0\uFF0CAI \u518D\u5E2E\u4F60\u8865\u5168", "info");
      return;
    }
    const payload = { action, fields: draft, focus: focus || "" };
    if (creating) {
      const refs = draftRefs.slice().sort(function(a, b) {
        return Number(!!b.primary) - Number(!!a.primary);
      }).slice(0, 2).map(function(r) {
        return { dataUrl: r.dataUrl, name: r.name, label: r.label, refRole: r.refRole, primary: !!r.primary };
      });
      if (action === "extract" && !refs.length) {
        toast("\u5148\u4E0A\u4F20\u4E00\u5F20\u53C2\u8003\u56FE\uFF0CAI \u624D\u80FD\u8BC6\u522B", "error");
        return;
      }
      if (refs.length) payload.refs = refs;
    } else if (selectedRole) {
      payload.roleId = selectedRole.id;
      if (action === "extract" && !(selectedRole.refs && selectedRole.refs.length)) {
        toast("\u8FD9\u4E2A\u89D2\u8272\u8FD8\u6CA1\u6709\u53C2\u8003\u56FE\uFF0C\u5148\u4E0A\u4F20\u6216\u751F\u6210\u4E00\u5F20\u53C2\u8003\u56FE", "error");
        return;
      }
    }
    setRoleAssistBusy(action);
    setRoleAssistNote("");
    try {
      const res = await apiPost("/roles/assist", payload);
      applyRoleAssistFields(res && res.fields);
      const note2 = res && res.notes || (action === "extract" ? "\u5DF2\u6839\u636E\u53C2\u8003\u56FE\u63D0\u53D6\u8BBE\u5B9A\uFF0C\u8BF7\u68C0\u67E5\u540E\u4FDD\u5B58" : "\u5DF2\u6574\u7406\u5916\u89C2\u4E0E\u89C6\u89C9\u951A\u70B9\uFF0C\u8BF7\u68C0\u67E5\u540E\u4FDD\u5B58");
      setRoleAssistNote(note2);
      toast(action === "extract" ? "AI \u5DF2\u8BC6\u522B\u53C2\u8003\u56FE\u5E76\u66F4\u65B0\u8349\u7A3F\uFF0C\u786E\u8BA4\u540E\u70B9\u4FDD\u5B58" : "AI \u5DF2\u6574\u7406\u89D2\u8272\u8BBE\u5B9A\u5E76\u66F4\u65B0\u8349\u7A3F\uFF0C\u786E\u8BA4\u540E\u70B9\u4FDD\u5B58", "success");
    } catch (e) {
      if (roleMountedRef.current) toast("\u89D2\u8272 AI \u52A9\u624B\u5931\u8D25\uFF1A" + String(e && e.message || e), "error");
    } finally {
      if (roleMountedRef.current) setRoleAssistBusy("");
    }
  }
  async function loadRolePreview() {
    setPreviewBusy(true);
    try {
      const res = await apiPost("/roles/prompt-preview", { fields: draft });
      if (roleMountedRef.current) setRolePreview(res);
    } catch (e) {
      if (roleMountedRef.current) setRolePreview({ error: String(e && e.message || e) });
    } finally {
      if (roleMountedRef.current) setPreviewBusy(false);
    }
  }
  function selectRole(role) {
    if (!role) return;
    setCreating(false);
    setSelectedId(role.id);
    setNote("");
    setRolePromptExtra("");
    setRoleAssistNote("");
    setRolePreview(null);
    setDeleteArmed(false);
    if (Array.isArray(role.refs) && Array.isArray(role.versions)) {
      setSelectedRole(role);
      setDraft(roleToDraft(role));
    } else if (!(selectedRole && selectedRole.id === role.id)) {
      setSelectedRole(null);
      setDraft(emptyRoleDraft());
    }
  }
  function startCreate() {
    setCreating(true);
    setSelectedId("");
    setSelectedRole(null);
    setDraft(emptyRoleDraft());
    setNote("");
    setRolePromptExtra("");
    setRoleAssistNote("");
    setRolePreview(null);
    setDeleteArmed(false);
    setDraftRefs([]);
    setCreateGen("portrait");
    setCreateGenTouched(false);
  }
  function draftCreateKind() {
    if (createGenTouched) return createGen;
    return draftRefs.length ? "threeView" : "portrait";
  }
  function updateDraftRef(localId, patch) {
    setDraftRefs(function(prev) {
      return prev.map(function(r) {
        return r.localId === localId ? Object.assign({}, r, patch) : r;
      });
    });
  }
  function setDraftPrimary(localId) {
    setDraftRefs(function(prev) {
      return prev.map(function(r) {
        return Object.assign({}, r, { primary: r.localId === localId });
      });
    });
  }
  function removeDraftRef(localId) {
    setDraftRefs(function(prev) {
      const next = prev.filter(function(r) {
        return r.localId !== localId;
      });
      if (next.length && !next.some(function(r) {
        return r.primary;
      })) next[0].primary = true;
      return next;
    });
  }
  async function addDraftRefFiles(fileList) {
    const files = Array.from(fileList || []);
    if (!files.length || createRefBusy) return;
    const room = 6 - draftRefs.length;
    if (room <= 0) {
      toast("\u53C2\u8003\u56FE\u6700\u591A\u4E0A\u4F20 6 \u5F20", "error");
      return;
    }
    if (files.length > room) toast("\u6700\u591A\u4E0A\u4F20 6 \u5F20\u53C2\u8003\u56FE\uFF0C\u5DF2\u5FFD\u7565\u591A\u4F59\u6587\u4EF6", "error");
    setCreateRefBusy(true);
    try {
      const added = [];
      for (const file of files.slice(0, room)) {
        if (!/^image\//.test(file.type)) {
          toast("\u53EA\u652F\u6301\u56FE\u7247\u6587\u4EF6\uFF1A" + file.name, "error");
          continue;
        }
        if (file.size > 30 * 1024 * 1024) {
          toast("\u5355\u5F20\u56FE\u7247\u4E0D\u80FD\u8D85\u8FC7 30MB\uFF1A" + file.name, "error");
          continue;
        }
        try {
          const dataUrl = await prepareReferenceDataUrl(file);
          added.push({
            localId: "draft-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 7),
            name: file.name || "\u53C2\u8003\u56FE",
            dataUrl,
            label: "",
            refRole: "\u53C2\u8003\u56FE",
            primary: false
          });
        } catch (e) {
          toast("\u8BFB\u53D6\u56FE\u7247\u5931\u8D25\uFF1A" + file.name, "error");
        }
      }
      if (!added.length) return;
      setDraftRefs(function(prev) {
        const next = prev.concat(added.map(function(r, i) {
          return Object.assign({}, r, { label: r.label || "\u53C2\u8003\u56FE " + (prev.length + i + 1) });
        }));
        if (!next.some(function(r) {
          return r.primary;
        })) next[0].primary = true;
        return next;
      });
    } finally {
      setCreateRefBusy(false);
    }
  }
  async function removeSelectedRole() {
    if (!selectedRole || saving) return;
    if (!deleteArmed) {
      setDeleteArmed(true);
      return;
    }
    setSaving(true);
    try {
      const name2 = selectedRole.name;
      const id = selectedRole.id;
      await apiDelete("/roles/" + encodeURIComponent(id));
      setDeleteArmed(false);
      setCreating(false);
      setSelectedId("");
      setSelectedRole(null);
      setDraft(emptyRoleDraft());
      setNote("");
      applyRoleToList(null, id);
      setRoleTotal(function(n) {
        return Math.max(0, n - 1);
      });
      toast("\u5DF2\u5220\u9664\u89D2\u8272\u300C" + name2 + "\u300D\uFF08\u79FB\u5165 workbench/.trash\uFF09", "success");
    } catch (e) {
      toast("\u5220\u9664\u5931\u8D25\uFF1A" + String(e && e.message || e), "error");
    } finally {
      setSaving(false);
    }
  }
  function clearActiveRoleJob() {
    writeStoredJob(sessionJobKey(ACTIVE_ROLE_JOB_KEY, resolveActiveSessionId()), null);
    taskStore.set("role", null);
  }
  async function pollRoleJob(jobId, kind, roleId) {
    const token = ++rolePollTokenRef.current;
    const initial = { id: jobId, kind, stage: "\u51C6\u5907\u4E2D\u2026" };
    setRoleJob(initial);
    taskStore.set("role", { id: jobId, kind, roleId: roleId || "", status: "running", stage: initial.stage });
    let failures = 0;
    for (; ; ) {
      if (!roleMountedRef.current || token !== rolePollTokenRef.current) return null;
      let job;
      try {
        job = await apiGet("/job?id=" + encodeURIComponent(jobId));
        failures = 0;
      } catch (e) {
        if (isAbortError(e)) return null;
        if (!roleMountedRef.current || token !== rolePollTokenRef.current) return null;
        failures++;
        if (e && e.status === 404) {
          const err = new Error("\u4EFB\u52A1\u4E0D\u5B58\u5728\uFF08\u53EF\u80FD\u5DF2\u8FC7\u671F\uFF09");
          err.status = 404;
          err.expired = true;
          throw err;
        }
        if (failures >= 5) throw e;
        await sleepMs(Math.min(5e3, 700 * Math.pow(2, failures - 1)));
        continue;
      }
      if (!roleMountedRef.current || token !== rolePollTokenRef.current) return null;
      if (job.status !== "running") return job;
      const next = { id: jobId, kind, stage: job.stage || "\u751F\u6210\u4E2D\u2026" };
      setRoleJob(next);
      taskStore.set("role", { id: jobId, kind, roleId: roleId || "", status: "running", stage: next.stage });
      await sleepMs(700);
    }
  }
  function throwRoleJobError(job, fallback) {
    const cancelled = job && job.status === "cancelled";
    const err = new Error(cancelled ? "\u5DF2\u53D6\u6D88\u751F\u6210" : job && job.error || fallback || "\u751F\u6210\u5931\u8D25");
    if (cancelled) err.cancelled = true;
    throw err;
  }
  function roleJobSuccessMessage(kind) {
    if (kind === "consistency") return "\u4E00\u81F4\u6027\u6D4B\u8BD5\u56FE\u5DF2\u751F\u6210\uFF0C\u8BF7\u68C0\u67E5\u5E76\u8BC4\u5206";
    return roleKindLabel(kind) + "\u5DF2\u751F\u6210\u5E76\u52A0\u5165\u53C2\u8003\u56FE";
  }
  async function resumeRoleJob(saved) {
    if (!saved || !saved.jobId) return;
    const roleId = saved.roleId || "";
    const kind = saved.kind || "portrait";
    if (roleId) setSelectedId(roleId);
    setActionBusy(kind);
    setRoleJob({ id: saved.jobId, kind, stage: "\u6062\u590D\u8FDB\u5EA6\u2026" });
    taskStore.set("role", { id: saved.jobId, kind, roleId, status: "running", stage: "\u6062\u590D\u8FDB\u5EA6\u2026" });
    try {
      const job = await pollRoleJob(saved.jobId, kind, roleId);
      if (!job) return;
      if (job.status !== "done") throwRoleJobError(job, "\u751F\u6210");
      let updated = null;
      try {
        const detail = await apiGet("/roles/" + encodeURIComponent(roleId));
        updated = detail && detail.role;
      } catch (detailErr) {
        updated = null;
      }
      if (!roleMountedRef.current) return;
      await refreshRoleData(updated || null);
      clearActiveRoleJob();
      toast(roleJobSuccessMessage(kind), "success");
    } catch (e) {
      if (!roleMountedRef.current) return;
      clearActiveRoleJob();
      if (e && e.status === 404) toast("\u4E4B\u524D\u7684\u751F\u6210\u4EFB\u52A1\u5DF2\u8FC7\u671F", "info");
      else {
        const msg = String(e && e.message || e);
        toast(e && e.cancelled ? msg : "\u751F\u6210\u5931\u8D25\uFF1A" + msg, e && e.cancelled ? "info" : "error");
      }
    } finally {
      if (roleMountedRef.current) {
        setRoleJob(null);
        setActionBusy("");
      }
    }
  }
  async function cancelRoleJob() {
    const id = roleJob && roleJob.id;
    if (!id) return;
    try {
      await apiPost("/job/cancel", { id });
      toast("\u5DF2\u8BF7\u6C42\u53D6\u6D88\u751F\u6210", "info");
    } catch (e) {
      toast("\u53D6\u6D88\u5931\u8D25\uFF1A" + String(e && e.message || e), "error");
    }
  }
  async function runRoleJobFlow(jobId, kind, roleId, successMessage) {
    try {
      const job = await pollRoleJob(jobId, kind, roleId);
      if (!job) return;
      if (job.status !== "done") throwRoleJobError(job, kind === "consistency" ? "\u4E00\u81F4\u6027\u6D4B\u8BD5\u751F\u6210" : "\u751F\u6210");
      let updated = null;
      try {
        const detail = await apiGet("/roles/" + encodeURIComponent(roleId));
        updated = detail && detail.role;
      } catch (detailErr) {
        updated = null;
      }
      if (!roleMountedRef.current) return;
      await refreshRoleData(updated || null);
      clearActiveRoleJob();
      toast(successMessage || roleJobSuccessMessage(kind), "success");
    } catch (e) {
      if (!roleMountedRef.current) return;
      clearActiveRoleJob();
      const msg = String(e && e.message || e);
      toast(e && e.cancelled ? msg : (kind === "consistency" ? "\u4E00\u81F4\u6027\u6D4B\u8BD5\u5931\u8D25\uFF1A" : "\u751F\u6210\u5931\u8D25\uFF1A") + msg, e && e.cancelled ? "info" : "error");
    } finally {
      if (roleMountedRef.current) {
        setRoleJob(null);
        setActionBusy("");
      }
    }
  }
  async function saveRole(generateKind) {
    if (saving) return;
    if (!String(draft.name || "").trim()) {
      toast("\u5148\u586B\u5199\u89D2\u8272\u540D\u79F0", "error");
      return;
    }
    setSaving(true);
    const wasCreating = creating;
    const extra = rolePromptExtra;
    try {
      const body = Object.assign({}, draft, { note: note.trim() || void 0 });
      if (wasCreating && draftRefs.length) {
        body.refs = draftRefs.map(function(r) {
          return {
            dataUrl: r.dataUrl,
            name: r.name,
            label: String(r.label || "").trim() || r.name,
            refRole: r.refRole,
            primary: !!r.primary
          };
        });
      }
      const res = wasCreating ? await apiPost("/roles", body) : await apiPut("/roles/" + encodeURIComponent(selectedId), body);
      const role = res.role;
      applyRoleToList(role, null, wasCreating);
      if (wasCreating) setRoleTotal(function(n) {
        return n + 1;
      });
      if (search || filter !== "all") await loadRoleList({ keepCount: true });
      setCreating(false);
      setSelectedRole(role);
      setSelectedId(role.id);
      setDraft(roleToDraft(role));
      setDraftRefs([]);
      setNote("");
      setRolePromptExtra("");
      const latest = role.versions && role.versions.length ? role.versions[role.versions.length - 1].version : "";
      const kindLabel = generateKind ? roleKindLabel(generateKind) : "";
      if (wasCreating && generateKind) {
        toast("\u89D2\u8272\u5DF2\u521B\u5EFA\uFF0C\u8BF7\u786E\u8BA4\u63D0\u793A\u8BCD\u540E\u751F\u6210" + kindLabel, "success");
        requestRoleGeneration(generateKind, role.id, extra, {
          fromCreate: true,
          successMessage: kindLabel + "\u5DF2\u751F\u6210\u5E76\u52A0\u5165\u53C2\u8003\u56FE",
          onCancel: function() {
            toast("\u5DF2\u53D6\u6D88\u751F\u6210" + kindLabel + "\uFF1B\u89D2\u8272\u5DF2\u4FDD\u5B58\uFF0C\u53EF\u7A0D\u540E\u5728\u8BE6\u60C5\u9875\u751F\u6210", "info");
          }
        });
      } else if (wasCreating && draftRefs.length) toast("\u5DF2\u521B\u5EFA\u89D2\u8272\u5E76\u6DFB\u52A0 " + draftRefs.length + " \u5F20\u53C2\u8003\u56FE\uFF0C\u521D\u59CB\u7248\u672C " + latest, "success");
      else toast(wasCreating ? "\u5DF2\u521B\u5EFA\u89D2\u8272\uFF0C\u521D\u59CB\u7248\u672C " + latest : "\u89D2\u8272\u5DF2\u4FDD\u5B58" + (latest ? "\uFF0C\u65B0\u7248\u672C " + latest : ""), "success");
    } catch (e) {
      if (roleMountedRef.current) toast("\u4FDD\u5B58\u5931\u8D25\uFF1A" + String(e && e.message || e), "error");
    } finally {
      if (roleMountedRef.current) setSaving(false);
    }
  }
  async function requestRoleGeneration(kind, targetRoleId, promptExtra, options) {
    const opts = options || {};
    const roleId = targetRoleId || selectedRole && selectedRole.id;
    if (!roleId || actionBusy) return;
    try {
      const previewRes = await apiPost("/roles/" + encodeURIComponent(roleId) + "/generate/preview", {
        kind,
        promptExtra: promptExtra || "",
        sessionId: resolveActiveSessionId()
      });
      if (!previewRes || !previewRes.confirmToken) throw new Error("\u63A5\u53E3\u6CA1\u6709\u8FD4\u56DE\u786E\u8BA4\u4EE4\u724C");
      const preview = previewRes.preview || {};
      const label = preview.label || roleKindLabel(kind);
      genConfirm.open({
        title: "\u786E\u8BA4\u751F\u6210" + label,
        subtitle: opts.fromCreate ? "\u89D2\u8272\u300C" + (preview.roleName || "") + "\u300D\u5DF2\u521B\u5EFA \xB7 \u786E\u8BA4\u540E\u624D\u4F1A\u8C03\u7528\u6A21\u578B\u751F\u6210" + label : "\u89D2\u8272\u300C" + (preview.roleName || "") + "\u300D \xB7 \u786E\u8BA4\u540E\u624D\u4F1A\u8C03\u7528\u6A21\u578B\u5E76\u52A0\u5165\u53C2\u8003\u56FE",
        preview,
        budget: previewRes.budget || null,
        confirmToken: previewRes.confirmToken,
        confirmLabel: "\u786E\u8BA4\u751F\u6210" + label,
        note: "\u786E\u8BA4\u540E\u4F1A\u8C03\u7528 " + providerLabel + " \u751F\u6210 1 \u5F20\u56FE\u7247\u5E76\u53EF\u80FD\u4EA7\u751F\u8D39\u7528\u3002",
        onCancel: opts.onCancel,
        onConfirm: async function(token, opts2) {
          const started = await apiPost("/roles/" + encodeURIComponent(roleId) + "/generate", {
            kind,
            promptExtra: promptExtra || "",
            confirmToken: token,
            sessionId: resolveActiveSessionId(),
            budgetOverride: !!(opts2 && opts2.budgetOverride)
          });
          if (!started || !started.jobId) throw new Error("\u63A5\u53E3\u6CA1\u6709\u8FD4\u56DE\u4EFB\u52A1 ID");
          writeStoredJob(sessionJobKey(ACTIVE_ROLE_JOB_KEY, resolveActiveSessionId()), { jobId: started.jobId, kind, roleId, savedAt: Date.now() });
          setActionBusy(kind);
          runRoleJobFlow(started.jobId, kind, roleId, opts2.successMessage || roleJobSuccessMessage(kind));
          return started;
        }
      });
    } catch (e) {
      toast("\u51C6\u5907\u751F\u6210\u5931\u8D25\uFF1A" + String(e && e.message || e), "error");
    }
  }
  return { loadRoleList, applyRoleToList, refreshRoleData, updateDraft, toggleRoleLock, applyRoleAssistFields, runRoleAssist, loadRolePreview, selectRole, startCreate, draftCreateKind, updateDraftRef, setDraftPrimary, removeDraftRef, addDraftRefFiles, removeSelectedRole, clearActiveRoleJob, pollRoleJob, throwRoleJobError, roleJobSuccessMessage, resumeRoleJob, cancelRoleJob, runRoleJobFlow, saveRole, requestRoleGeneration };
}

// src/client/workbench/RoleWorkspace.js
function RoleWorkspace(props) {
  const onRoleMutation = props.onRoleMutation;
  const initialRoles = Array.isArray(props.roles) ? props.roles : [];
  const onUseRole = props.onUseRole;
  const onOpenImage = props.onOpenImage;
  const onAnalyzeReference = props.onAnalyzeReference;
  const toast = props.toast;
  const providerLabel = props.providerLabel || "\u751F\u56FE\u6A21\u578B";
  const rolePrompts = props.rolePrompts || null;
  const assistInfo = props.roleAssist || { available: false, model: "", visionAvailable: false, visionReason: "" };
  const outfitEntries = props.library && props.library.entries && props.library.entries.outfits || [];
  const [roles, setRoles] = useState(initialRoles);
  const [roleTotal, setRoleTotal] = useState(props.rolesTotal !== void 0 ? props.rolesTotal : initialRoles.length);
  const [roleListBusy, setRoleListBusy] = useState(false);
  const [roleMoreBusy, setRoleMoreBusy] = useState(false);
  const [selectedId, setSelectedId] = useState("");
  const [selectedRole, setSelectedRole] = useState(null);
  const [detailBusy, setDetailBusy] = useState(false);
  const [compare, setCompare] = useState(null);
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState(emptyRoleDraft);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [refBusy, setRefBusy] = useState(false);
  const [uploadRefRole, setUploadRefRole] = useState("\u53C2\u8003\u56FE");
  const [draftRefs, setDraftRefs] = useState([]);
  const [createRefBusy, setCreateRefBusy] = useState(false);
  const [createGen, setCreateGen] = useState("portrait");
  const [createGenTouched, setCreateGenTouched] = useState(false);
  const [actionBusy, setActionBusy] = useState("");
  const [roleJob, setRoleJob] = useState(null);
  const [rolePromptExtra, setRolePromptExtra] = useState("");
  const rolePollTokenRef = useRef(0);
  const roleMountedRef = useRef(true);
  const detailReqRef = useRef(0);
  const roleListSeqRef = useRef(0);
  const roleListAbortRef = useRef(null);
  const roleFilterReadyRef = useRef(false);
  const [consistencyScore, setConsistencyScore] = useState("");
  const [consistencyNote, setConsistencyNote] = useState("");
  const [consistencyScenes, setConsistencyScenes] = useState(function() {
    return rolePrompts && Array.isArray(rolePrompts.consistency) ? rolePrompts.consistency.join("\n") : "";
  });
  const [consistencyDrafts, setConsistencyDrafts] = useState({});
  const [deleteArmed, setDeleteArmed] = useState(false);
  const [trashOpen, setTrashOpen] = useState(false);
  const [trashItems, setTrashItems] = useState([]);
  const [trashLoading, setTrashLoading] = useState(false);
  const [trashBusy, setTrashBusy] = useState("");
  const [roleAssistBusy, setRoleAssistBusy] = useState("");
  const [roleAssistNote, setRoleAssistNote] = useState("");
  const [previewOpen, setPreviewOpen] = useState(false);
  const [rolePreview, setRolePreview] = useState(null);
  const [previewBusy, setPreviewBusy] = useState(false);
  const refFileRef = useRef(null);
  const draftRefFileRef = useRef(null);
  const compareDialogRef = useRef(null);
  const trashDialogRef = useRef(null);
  const genConfirm = useGenerateConfirm();
  useDialogA11y(!!compare, function() {
    setCompare(null);
  }, compareDialogRef);
  useDialogA11y(trashOpen, function() {
    setTrashOpen(false);
  }, trashDialogRef);
  useEffect(function() {
    const timer = setTimeout(function() {
      if (creating) {
        syncWorkbenchContext({
          workspace: "role",
          selectedRole: String(draft.name || "").trim() ? {
            id: "",
            name: draft.name,
            status: draft.status,
            appearance: draft.appearance,
            face: draft.face,
            hair: draft.hair,
            persona: draft.persona,
            tags: draft.tags,
            refsCount: draftRefs.length
          } : null
        });
        return;
      }
      if (selectedRole) {
        syncWorkbenchContext({
          workspace: "role",
          selectedRole: {
            id: selectedRole.id,
            name: selectedRole.name,
            status: selectedRole.status,
            appearance: selectedRole.appearance,
            face: selectedRole.face,
            hair: selectedRole.hair,
            persona: selectedRole.persona,
            tags: selectedRole.tags,
            refsCount: Array.isArray(selectedRole.refs) ? selectedRole.refs.length : 0
          }
        });
        return;
      }
      syncWorkbenchContext({ workspace: "role", selectedRole: null });
    }, 350);
    return function() {
      clearTimeout(timer);
    };
  }, [creating, selectedRole, draft.name, draft.status, draft.appearance, draft.face, draft.hair, draft.persona, draft.tags, draftRefs.length]);
  const coreActions = createRoleWorkspaceCoreActions({ actionBusy, assistInfo, createGen, createGenTouched, createRefBusy, creating, deleteArmed, draft, draftRefs, filter, genConfirm, note, onRoleMutation, providerLabel, roleAssistBusy, roleJob, roleListAbortRef, roleListSeqRef, roleMoreBusy, roleMountedRef, rolePollTokenRef, rolePromptExtra, roles, saving, search, selectedId, selectedRole, setActionBusy, setCreateGen, setCreateGenTouched, setCreateRefBusy, setCreating, setDeleteArmed, setDraft, setDraftRefs, setNote, setPreviewBusy, setRoleAssistBusy, setRoleAssistNote, setRoleJob, setRoleListBusy, setRoleMoreBusy, setRolePreview, setRolePromptExtra, setRoleTotal, setRoles, setSaving, setSelectedId, setSelectedRole, toast });
  const { loadRoleList, applyRoleToList, refreshRoleData, updateDraft, toggleRoleLock, applyRoleAssistFields, runRoleAssist, loadRolePreview, selectRole, startCreate, draftCreateKind, updateDraftRef, setDraftPrimary, removeDraftRef, addDraftRefFiles, removeSelectedRole, clearActiveRoleJob, pollRoleJob, throwRoleJobError, roleJobSuccessMessage, resumeRoleJob, cancelRoleJob, runRoleJobFlow, saveRole, requestRoleGeneration } = coreActions;
  const visibleRoles = roles;
  useEffect(function() {
    roleMountedRef.current = true;
    if (!initialRoles.length) loadRoleList({});
    const saved = readStoredJob(sessionJobKey(ACTIVE_ROLE_JOB_KEY, resolveActiveSessionId()));
    if (saved && saved.roleId) {
      setSelectedId(saved.roleId);
      resumeRoleJob(saved);
    }
    return function() {
      roleMountedRef.current = false;
      rolePollTokenRef.current++;
      roleListSeqRef.current++;
      if (roleListAbortRef.current) {
        try {
          roleListAbortRef.current.abort();
        } catch (e) {
        }
      }
    };
  }, []);
  useEffect(function() {
    if (!roleFilterReadyRef.current) {
      roleFilterReadyRef.current = true;
      return void 0;
    }
    const timer = setTimeout(function() {
      loadRoleList({});
    }, 250);
    return function() {
      clearTimeout(timer);
    };
  }, [search, filter]);
  useEffect(function() {
    if (!selectedRole) {
      setConsistencyScore("");
      setConsistencyNote("");
      return;
    }
    const c = selectedRole.consistency || {};
    setConsistencyScore(c.score ? String(c.score) : "");
    setConsistencyNote(c.note || "");
  }, [selectedRole && selectedRole.id, selectedRole && selectedRole.consistency && selectedRole.consistency.updatedAt]);
  useEffect(function() {
    if (creating) return;
    if (roles.length === 0) {
      if (selectedId) {
        setSelectedId("");
        setSelectedRole(null);
        setDraft(emptyRoleDraft());
        setNote("");
      }
      return;
    }
    if (!selectedId || !roles.some(function(r) {
      return r.id === selectedId;
    })) {
      const first = roles[0];
      setSelectedId(first.id);
      setSelectedRole(null);
      setNote("");
    }
  }, [roles, selectedId, creating]);
  useEffect(function() {
    if (creating || !selectedId) return void 0;
    if (selectedRole && selectedRole.id === selectedId && Array.isArray(selectedRole.refs) && Array.isArray(selectedRole.versions)) return void 0;
    let alive = true;
    const token = ++detailReqRef.current;
    setDetailBusy(true);
    apiGet("/roles/" + encodeURIComponent(selectedId)).then(function(res) {
      if (!alive || token !== detailReqRef.current) return;
      const role = res && res.role;
      if (!role) return;
      setSelectedRole(role);
      setDraft(roleToDraft(role));
      setNote("");
    }).catch(function(e) {
      if (alive) toast("\u8BFB\u53D6\u89D2\u8272\u8BE6\u60C5\u5931\u8D25\uFF1A" + String(e && e.message || e), "error");
    }).finally(function() {
      if (alive && token === detailReqRef.current) setDetailBusy(false);
    });
    return function() {
      alive = false;
    };
  }, [selectedId, creating]);
  useEffect(function() {
    if (!previewOpen) return void 0;
    const timer = setTimeout(function() {
      loadRolePreview();
    }, 350);
    return function() {
      clearTimeout(timer);
    };
  }, [previewOpen, draft.name, draft.appearance, draft.face, draft.hair, draft.eyes, draft.body, draft.signature, draft.defaultOutfit, draft.defaultOutfitId, JSON.stringify(draft.locks)]);
  const referenceActions = createRoleWorkspaceReferenceActions({ actionBusy, applyRoleToList, filter, loadRoleList, onRoleMutation, refBusy, refreshRoleData, requestRoleGeneration, roleMountedRef, rolePromptExtra, selectedRole, setActionBusy, setCompare, setCreating, setRefBusy, setRoleTotal, setSelectedRole, setTrashBusy, setTrashItems, setTrashLoading, setTrashOpen, toast, trashBusy, uploadRefRole });
  const { toggleFavorite, addReferenceFile, setPrimary, setReferenceType, adoptHistoryBaseline, adoptBestConsistencyBaseline, removeReference, compareVersion, loadTrash, openTrash, restoreFromTrash, generatePortrait, generateFullBody, generateThreeView, generateExpression } = referenceActions;
  const consistencyActions = createRoleWorkspaceConsistencyActions({ actionBusy, consistencyDrafts, consistencyNote, consistencyScenes, consistencyScore, genConfirm, providerLabel, refreshRoleData, runRoleJobFlow, selectedRole, setActionBusy, setConsistencyDrafts, setNote, toast });
  const { parseConsistencyScenes, consistencyAdviceFor, consistencyDraftOf, updateConsistencyDraft, saveConsistencyResult, requestConsistencyRun, runConsistency, rerunConsistencyScene, rerunFailedOrLow, saveConsistency, rollback } = consistencyActions;
  const primaryRef = rolePrimaryRefOf(selectedRole);
  const baselineInfo = selectedRole && selectedRole.baseline && primaryRef && selectedRole.baseline.refId === primaryRef.id ? selectedRole.baseline : null;
  const baselineSourceText = baselineInfo ? roleBaselineSourceLabel(baselineInfo.source) : "";
  const latestVersion = selectedRole && selectedRole.versions && selectedRole.versions.length ? selectedRole.versions[selectedRole.versions.length - 1].version : "";
  const roleAssetPrompts = ["portrait", "fullBody", "expression", "threeView"].map(function(kind) {
    return rolePrompts && rolePrompts.assets ? rolePrompts.assets[kind] : null;
  }).filter(Boolean);
  const consistencyPrompts = rolePrompts && Array.isArray(rolePrompts.consistency) ? rolePrompts.consistency : [];
  const createKind = draftCreateKind();
  const createKindLabel = roleKindLabel(createKind);
  const view = {
    actionBusy,
    addDraftRefFiles,
    addReferenceFile,
    adoptBestConsistencyBaseline,
    adoptHistoryBaseline,
    assistInfo,
    baselineSourceText,
    cancelRoleJob,
    compare,
    compareDialogRef,
    compareVersion,
    consistencyAdviceFor,
    consistencyDraftOf,
    consistencyNote,
    consistencyPrompts,
    consistencyScenes,
    consistencyScore,
    createKind,
    createKindLabel,
    createRefBusy,
    creating,
    deleteArmed,
    detailBusy,
    draft,
    draftRefFileRef,
    draftRefs,
    filter,
    genConfirm,
    generateExpression,
    generateFullBody,
    generatePortrait,
    generateThreeView,
    latestVersion,
    loadRoleList,
    note,
    onOpenImage,
    onAnalyzeReference,
    onUseRole,
    openTrash,
    outfitEntries,
    parseConsistencyScenes,
    previewBusy,
    primaryRef,
    providerLabel,
    refBusy,
    refFileRef,
    removeDraftRef,
    removeReference,
    removeSelectedRole,
    rerunConsistencyScene,
    rerunFailedOrLow,
    restoreFromTrash,
    roleAssetPrompts,
    roleAssistBusy,
    roleAssistNote,
    roleJob,
    roleListBusy,
    roleMoreBusy,
    rolePreview,
    rolePromptExtra,
    roleTotal,
    roles,
    rollback,
    runConsistency,
    runRoleAssist,
    saveConsistency,
    saveConsistencyResult,
    saveRole,
    saving,
    search,
    selectRole,
    selectedId,
    selectedRole,
    setCompare,
    setConsistencyNote,
    setConsistencyScenes,
    setConsistencyScore,
    setCreateGen,
    setCreateGenTouched,
    setCreating,
    setDeleteArmed,
    setDraft,
    setDraftPrimary,
    setDraftRefs,
    setFilter,
    setNote,
    setPreviewOpen,
    setPrimary,
    setReferenceType,
    setRolePromptExtra,
    setSearch,
    setSelectedId,
    setTrashOpen,
    setUploadRefRole,
    startCreate,
    toast,
    toggleFavorite,
    toggleRoleLock,
    trashBusy,
    trashDialogRef,
    trashItems,
    trashLoading,
    trashOpen,
    updateConsistencyDraft,
    updateDraft,
    updateDraftRef,
    uploadRefRole,
    visibleRoles
  };
  return renderRoleWorkspace(view);
}

// src/client/workbench/Shelf.js
function Shelf(props) {
  const library = props.library;
  const loading = props.loading;
  const category = props.category;
  const setCategory = props.setCategory;
  const search = props.search;
  const setSearch = props.setSearch;
  const targetSlot = props.targetSlot;
  const onPick = props.onPick;
  const onUploadFiles = props.onUploadFiles;
  const uploading = props.uploading;
  const onPickGallery = props.onPickGallery;
  const onManageLibrary = props.onManageLibrary;
  const fileInputRef = useRef(null);
  const [tab, setTab] = useState("local");
  const [galLib, setGalLib] = useState("face");
  const [galItems, setGalItems] = useState(null);
  const [galLoading, setGalLoading] = useState(false);
  const [galError, setGalError] = useState("");
  const [galSafe, setGalSafe] = useState(true);
  const [galLimit, setGalLimit] = useState(48);
  const [galPickKey, setGalPickKey] = useState("");
  const [preview, setPreview] = useState(null);
  const [previewBusy, setPreviewBusy] = useState(false);
  const previewDialogRef = useRef(null);
  useDialogA11y(!!preview, function() {
    if (!previewBusy) setPreview(null);
  }, previewDialogRef);
  const entries = useMemo(function() {
    const q = String(search || "").trim().toLowerCase();
    const out = [];
    if (tab === "local") {
      const src = library && library.entries || {};
      for (let i = 0; i < CATS.length; i++) {
        const c = CATS[i];
        if (category !== "all" && category !== c) continue;
        const list = src[c] || [];
        for (let j = 0; j < list.length; j++) {
          const e = Object.assign({ category: c }, list[j]);
          if (q) {
            const hay = [e.name, e.description, e.id].concat(e.tags || [], e.aliases || []).join(" ").toLowerCase();
            if (hay.indexOf(q) < 0) continue;
          }
          out.push(e);
        }
        if (category === c) break;
      }
      return out;
    }
    if (tab === "roles") {
      const roleList = props.roles || [];
      for (let i = 0; i < roleList.length; i++) {
        const role = roleList[i];
        if (!role) continue;
        const pr = rolePrimaryRefOf(role);
        if (q) {
          const hay = [role.name, role.appearance, role.status, role.tags].join(" ").toLowerCase();
          if (hay.indexOf(q) < 0) continue;
        }
        const roleTags = String(role.tags || "").split(/[，,]/).map(function(x) {
          return x.trim();
        }).filter(Boolean);
        out.push({
          category: "roles",
          id: role.id,
          virtual: "role",
          name: role.name || "\u672A\u547D\u540D\u89D2\u8272",
          description: role.appearance || role.face || "",
          tags: [role.status || "\u8349\u7A3F"].concat(roleTags).slice(0, 2),
          path: pr ? roleRefPath(role.id, pr.id) : "",
          roleId: role.id
        });
      }
      return out;
    }
    if (tab === "history") {
      const hist = props.history || [];
      for (let i = 0; i < hist.length; i++) {
        const record = hist[i];
        if (!record || record.status !== "done" || !Array.isArray(record.files)) continue;
        for (let j = 0; j < record.files.length; j++) {
          const prompt = String(record.prompt || "").trim();
          if (q) {
            const hay = [prompt, record.mode, record.id].join(" ").toLowerCase();
            if (hay.indexOf(q) < 0) continue;
          }
          out.push({
            category: "history",
            id: record.id + ":" + j,
            virtual: "history",
            name: prompt ? prompt.length > 26 ? prompt.slice(0, 26) + "\u2026" : prompt : "\u751F\u6210\u7ED3\u679C " + (j + 1),
            description: prompt,
            tags: [record.mode || "\u751F\u6210", formatTime(record.createdAt)].filter(Boolean),
            path: historyImagePath(record.id, j),
            record,
            index: j
          });
        }
      }
      return out;
    }
    return out;
  }, [library, category, search, tab, props.roles, props.history]);
  function onFiles(ev) {
    const files = ev.target.files ? Array.from(ev.target.files) : [];
    ev.target.value = "";
    if (files.length) onUploadFiles(files);
  }
  useEffect(function() {
    if (tab !== "online") return;
    let alive = true;
    setGalLoading(true);
    setGalError("");
    setGalLimit(48);
    galEnsureLib(galLib).then(function(items) {
      if (alive) setGalItems(items);
    }).catch(function(e) {
      if (alive) {
        setGalItems(null);
        setGalError(String(e.message || e));
      }
    }).finally(function() {
      if (alive) setGalLoading(false);
    });
    return function() {
      alive = false;
    };
  }, [tab, galLib]);
  const galleryFiltered = useMemo(function() {
    let list = galItems || [];
    if (galSafe) list = list.filter(function(it) {
      return !it.nsfw;
    });
    const q = String(search || "").trim().toLowerCase();
    if (q) list = list.filter(function(it) {
      return String(it.search || "").indexOf(q) >= 0 || String(it.title || "").toLowerCase().indexOf(q) >= 0;
    });
    return list;
  }, [galItems, galSafe, search]);
  async function refreshGallery() {
    setGalLoading(true);
    setGalError("");
    try {
      const items = await galRefreshLib(galLib);
      setGalItems(items);
      setGalLimit(48);
    } catch (e) {
      setGalItems(null);
      setGalError(String(e.message || e));
    } finally {
      setGalLoading(false);
    }
  }
  async function pickGallery(item) {
    if (galPickKey) return;
    const key = item.lib + ":" + item.id;
    setGalPickKey(key);
    try {
      const rel = galFullPath(item);
      if (!rel) throw new Error("\u8BE5\u6761\u76EE\u7F3A\u5C11\u56FE\u7247\u5730\u5740");
      const blob = await galFetchBlob(rel);
      const dataUrl = await galBlobDataUrl(blob);
      const ext = (blob.type.split("/")[1] || "jpg").replace("jpeg", "jpg");
      const safeId = String(item.angles && item.angles[item.cur] ? item.angles[item.cur].id : item.id).replace(/[^\w\-]+/g, "_").slice(0, 40);
      const name2 = "online-" + item.lib + "-" + safeId + "." + ext;
      await onPickGallery(item, dataUrl, name2);
      return true;
    } catch (e) {
      props.onError && props.onError("\u52A0\u8F7D\u5728\u7EBF\u53C2\u8003\u5931\u8D25\uFF1A" + String(e.message || e));
      return false;
    } finally {
      setGalPickKey("");
    }
  }
  function openPreview(e) {
    const kindLabel = e.category === "roles" ? "\u89D2\u8272\u5E93" : e.category === "history" ? "\u751F\u6210\u7ED3\u679C" : CAT_LABELS[e.category];
    setPreview({
      virtual: e.virtual || "local",
      entry: e,
      name: e.name || "\u7D20\u6750\u9884\u89C8",
      kindLabel,
      tags: e.tags || [],
      description: e.description || "",
      path: e.virtual ? e.path : libraryPath(e)
    });
  }
  async function confirmPreview() {
    if (!preview || previewBusy) return;
    if (preview.virtual === "online") {
      if (galPickKey) return;
      setPreviewBusy(true);
      try {
        const ok = await pickGallery(preview.item);
        if (ok) setPreview(null);
      } finally {
        setPreviewBusy(false);
      }
      return;
    }
    const e = preview.entry;
    setPreview(null);
    if (e.virtual === "role") {
      if (props.onPickRole) props.onPickRole(e.roleId);
    } else if (e.virtual === "history") {
      if (props.onPickHistory) props.onPickHistory(e.record, e.index);
    } else if (onPick) {
      onPick(e);
    }
  }
  const roleCount = (props.roles || []).length;
  const historyCount = (props.history || []).reduce(function(n, r) {
    return n + (r && Array.isArray(r.files) ? r.files.length : 0);
  }, 0);
  const libraryRoot = props.libraryRoot || "~/.dsh/image-studio/library/";
  const emptyTitle = tab === "roles" ? "\u89D2\u8272\u5E93\u8FD8\u6CA1\u6709\u89D2\u8272" : tab === "history" ? "\u8FD8\u6CA1\u6709\u751F\u6210\u7ED3\u679C" : category === "all" && !search ? "\u672C\u5730\u7D20\u6750\u4E3A\u7A7A" : "\u6CA1\u6709\u5339\u914D\u7684\u7D20\u6750";
  const emptySub = tab === "roles" ? "\u53BB\u300C\u89D2\u8272\u5E93\u300D\u65B0\u5EFA\u89D2\u8272" : tab === "history" ? "\u5728\u300C\u56FE\u7247\u521B\u4F5C\u300D\u751F\u6210\u540E\u4F1A\u51FA\u73B0\u5728\u8FD9\u91CC" : category === "all" && !search && (roleCount || historyCount) ? (roleCount ? "\u89D2\u8272\u5E93\u6709 " + roleCount + " \u4E2A\u89D2\u8272" : "") + (roleCount && historyCount ? "\uFF0C" : "") + (historyCount ? "\u751F\u6210\u7ED3\u679C\u6709 " + historyCount + " \u5F20" : "") + "\uFF0C\u53EF\u5728\u4E0A\u65B9\u6807\u7B7E\u67E5\u770B\uFF1B\u672C\u5730\u7D20\u6750\u653E\u5230 " + libraryRoot : "\u53EF\u4EE5\u76F4\u63A5\u4E0A\u4F20\u53C2\u8003\u56FE\uFF1B\u6216\u628A\u7D20\u6750\u653E\u5230 " + libraryRoot;
  const localList = tab === "local" && loading ? h("div", { className: "iwb-empty" }, "\u8BFB\u53D6\u672C\u5730\u7D20\u6750\u5E93\u2026") : entries.length === 0 ? h("div", { className: "iwb-empty" }, [
    h("div", { key: "a" }, emptyTitle),
    h("div", { key: "b", className: "iwb-empty-sub" }, emptySub)
  ]) : entries.map(function(e) {
    const key = e.category + ":" + e.id;
    const virtual = !!e.virtual;
    const thumbPath = virtual ? e.path : libraryPath(e);
    const kindLabel = e.category === "roles" ? "\u89D2\u8272\u5E93" : e.category === "history" ? "\u751F\u6210\u7ED3\u679C" : CAT_LABELS[e.category];
    return h("button", {
      key,
      type: "button",
      className: "iwb-asset-card",
      title: (e.description ? e.description + " \xB7 " : "") + "\u70B9\u51FB\u9884\u89C8\u5927\u56FE",
      onClick: function() {
        openPreview(e);
      }
    }, [
      h("div", { key: "thumb", className: "iwb-asset-thumb" }, thumbPath ? h(Img, { path: thumbPath, alt: e.name }) : h("span", { key: "init" }, String(e.name || "\u89D2").slice(0, 1))),
      h("div", { key: "meta", className: "iwb-asset-meta" }, [
        h("div", { key: "n", className: "iwb-asset-name", title: e.name }, e.name),
        h("div", { key: "t", className: "iwb-asset-tag" }, kindLabel + (e.tags && e.tags.length ? " \xB7 " + e.tags.slice(0, 2).join(" / ") : ""))
      ])
    ]);
  });
  const localListWithMore = tab === "local" && entries.length > 0 && props.onLoadMoreLibrary ? h(React.Fragment, null, [
    localList,
    props.libraryHasMore ? h("button", {
      key: "library-more",
      type: "button",
      className: "iwb-btn small",
      style: { margin: "6px 0", flexShrink: 0 },
      disabled: !!props.libraryLoadingMore,
      onClick: props.onLoadMoreLibrary
    }, props.libraryLoadingMore ? "\u52A0\u8F7D\u4E2D\u2026" : "\u52A0\u8F7D\u66F4\u591A\u7D20\u6750") : null
  ]) : localList;
  const onlineList = tab === "online" ? [
    h("div", { key: "galchips", className: "iwb-chip-row", style: { padding: "0 0 8px" } }, GAL_LIBS.map(function(x) {
      return h("button", {
        key: x[0],
        type: "button",
        className: cx("iwb-chip", galLib === x[0] && "active"),
        onClick: function() {
          setGalLib(x[0]);
        }
      }, x[1]);
    }).concat([
      h("button", {
        key: "safe",
        type: "button",
        className: cx("iwb-chip", galSafe && "active"),
        title: "\u8FC7\u6EE4\u654F\u611F\u5185\u5BB9",
        onClick: function() {
          setGalSafe(function(v) {
            return !v;
          });
        }
      }, galSafe ? "\u5B89\u5168\u8FC7\u6EE4 \xB7 \u5F00" : "\u5B89\u5168\u8FC7\u6EE4 \xB7 \u5173"),
      h("button", { key: "refresh", type: "button", className: "iwb-chip", title: "\u5237\u65B0\u5728\u7EBF\u6570\u636E", onClick: refreshGallery }, "\u5237\u65B0")
    ])),
    galLoading ? h("div", { key: "gl", className: "iwb-empty" }, [h("span", { key: "s", className: "iwb-spinner" }), " \u52A0\u8F7D\u5728\u7EBF\u56FE\u5E93\u2026"]) : galError ? h("div", { key: "ge", className: "iwb-empty" }, [
      h("div", { key: "a" }, "\u5728\u7EBF\u56FE\u5E93\u52A0\u8F7D\u5931\u8D25"),
      h("div", { key: "b", className: "iwb-empty-sub" }, galError),
      h("button", { key: "r", type: "button", className: "iwb-btn small", style: { marginTop: "8px" }, onClick: refreshGallery }, "\u91CD\u8BD5")
    ]) : galleryFiltered.length === 0 ? h("div", { key: "g0", className: "iwb-empty" }, "\u6CA1\u6709\u5339\u914D\u7684\u5728\u7EBF\u53C2\u8003") : galleryFiltered.slice(0, galLimit).map(function(it) {
      const key = it.lib + ":" + it.id;
      const angle = it.angles && it.angles[it.cur] ? it.angles[it.cur].angle : "";
      return h("button", {
        key,
        type: "button",
        className: "iwb-asset-card",
        title: [it.title, it.cat, it.cat2, it.desc].filter(Boolean).join(" \xB7 "),
        disabled: !!galPickKey,
        onClick: function() {
          setPreview({
            virtual: "online",
            item: it,
            name: it.title || it.id,
            kindLabel: "\u5728\u7EBF\u53C2\u8003",
            tags: [it.cat, it.cat2, angle].filter(Boolean),
            description: it.desc || "",
            path: galThumbPath(it)
          });
        }
      }, [
        h("div", { key: "thumb", className: "iwb-asset-thumb" }, h(GalleryThumb, { path: galThumbPath(it), alt: it.title || "" })),
        h("div", { key: "meta", className: "iwb-asset-meta" }, [
          h("div", { key: "n", className: "iwb-asset-name", title: it.title || it.id }, it.title || it.id),
          h("div", { key: "t", className: "iwb-asset-tag" }, [it.cat, it.cat2, angle].filter(Boolean).join(" \xB7 ") || it.lib),
          galPickKey === key ? h("div", { key: "p", className: "iwb-asset-tag" }, "\u52A0\u5165\u4E2D\u2026") : null
        ])
      ]);
    }),
    galleryFiltered.length > galLimit ? h("button", { key: "more", type: "button", className: "iwb-btn small", style: { marginTop: "2px" }, onClick: function() {
      setGalLimit(function(n) {
        return n + 48;
      });
    } }, "\u52A0\u8F7D\u66F4\u591A\uFF08\u5269\u4F59 " + (galleryFiltered.length - galLimit) + "\uFF09") : null,
    h("div", { key: "lic", className: "iwb-gal-license" }, "\u8FD0\u884C\u65F6\u4ECE\u516C\u5F00 CDN \u62C9\u53D6\uFF0C\u4E0D\u6253\u5305\u56FE\u7247\uFF1B\u975E CC0 \u56FE\u5E93\u4EC5\u4F9B\u4E34\u65F6\u53C2\u8003\uFF0C\u4E0D\u4F1A\u4FDD\u5B58\u5230\u672C\u5730\u7D20\u6750\u5E93\u6216\u5BFC\u51FA\u3002")
  ] : null;
  const shelfSub = tab === "online" ? "\u5728\u7EBF\u53C2\u8003 \xB7 \u70B9\u51FB\u52A0\u5165\u300C" + slotLabel(targetSlot) + "\u300D" : tab === "roles" ? "\u89D2\u8272\u5E93 \xB7 \u70B9\u51FB\u5173\u8054\u5F53\u524D\u6A21\u5F0F" : tab === "history" ? "\u751F\u6210\u7ED3\u679C \xB7 \u70B9\u51FB\u52A0\u5165\u300C" + slotLabel(targetSlot) + "\u300D" : "\u70B9\u51FB\u52A0\u5165\u300C" + slotLabel(targetSlot) + "\u300D\u69FD\u4F4D";
  const searchPlaceholder = tab === "online" ? "\u641C\u7D22\u5728\u7EBF\u56FE\u5E93\u63CF\u8FF0 / \u6807\u7B7E" : tab === "roles" ? "\u641C\u7D22\u89D2\u8272\u540D\u79F0\u3001\u5916\u89C2\u3001\u6807\u7B7E" : tab === "history" ? "\u641C\u7D22\u751F\u6210\u63D0\u793A\u8BCD\u3001\u6A21\u5F0F" : "\u641C\u7D22\u540D\u79F0\u3001\u63CF\u8FF0\u3001\u6807\u7B7E";
  return h(React.Fragment, null, [
    h("aside", { key: "aside", className: "iwb-side" }, [
      h("div", { key: "head", className: "iwb-side-head" }, [
        h("div", { key: "t" }, [
          h("div", { key: "a", className: "iwb-side-title" }, "\u7D20\u6750\u5E93"),
          h("div", { key: "b", className: "iwb-side-sub", title: shelfSub }, shelfSub)
        ]),
        h("div", { key: "head-actions", className: "iwb-side-head-actions" }, [
          h("button", {
            key: "m",
            type: "button",
            className: "iwb-icon-btn tiny",
            title: "\u7BA1\u7406\u7D20\u6750\u5E93",
            "aria-label": "\u7BA1\u7406\u7D20\u6750\u5E93",
            onClick: function() {
              if (onManageLibrary) onManageLibrary();
            }
          }, h(Icon, { name: "folder", size: 14 })),
          h("button", {
            key: "u",
            type: "button",
            className: "iwb-btn small",
            disabled: uploading,
            title: "\u4E0A\u4F20\u53C2\u8003\u56FE\u5E76\u52A0\u5165\u5F53\u524D\u69FD\u4F4D\uFF08\u4E0D\u4FDD\u5B58\u5230\u7D20\u6750\u5E93\uFF09",
            onClick: function() {
              if (fileInputRef.current) fileInputRef.current.click();
            }
          }, [h(Icon, { key: "i", name: "upload", size: 13 }), uploading ? "\u4E0A\u4F20\u4E2D\u2026" : "\u4E0A\u4F20"])
        ]),
        h("input", { key: "f", ref: fileInputRef, type: "file", accept: "image/*", multiple: true, style: { display: "none" }, onChange: onFiles })
      ]),
      h("div", { key: "mode", className: "iwb-side-tabs" }, [
        h("button", { key: "local", type: "button", className: cx("iwb-side-tab", tab === "local" && "active"), onClick: function() {
          setTab("local");
        }, title: "\u672C\u5730\u7D20\u6750\u5E93" }, "\u672C\u5730"),
        h("button", { key: "roles", type: "button", className: cx("iwb-side-tab", tab === "roles" && "active"), onClick: function() {
          setTab("roles");
        }, title: "\u89D2\u8272\u5E93" }, "\u89D2\u8272"),
        h("button", { key: "history", type: "button", className: cx("iwb-side-tab", tab === "history" && "active"), onClick: function() {
          setTab("history");
        }, title: "\u751F\u6210\u7ED3\u679C" }, "\u751F\u6210"),
        h("button", { key: "online", type: "button", className: cx("iwb-side-tab", tab === "online" && "active"), onClick: function() {
          setTab("online");
        }, title: "\u5728\u7EBF\u53C2\u8003\u56FE\u5E93" }, "\u5728\u7EBF")
      ]),
      h("div", { key: "search", className: "iwb-search-row" }, h(SearchInput, {
        key: "s",
        value: search,
        placeholder: searchPlaceholder,
        onChange: function(e) {
          setSearch(e.target.value);
        },
        onClear: function() {
          setSearch("");
        }
      })),
      tab === "local" ? h(
        "div",
        { key: "tabs", className: "iwb-chip-row iwb-chip-row-shelf" },
        [["all", "\u5168\u90E8"]].concat(CATS.map(function(c) {
          return [c, CAT_LABELS[c]];
        })).map(function(x) {
          return h("button", {
            key: x[0],
            type: "button",
            className: cx("iwb-chip", category === x[0] && "active"),
            "aria-pressed": category === x[0],
            onClick: function() {
              setCategory(x[0]);
            }
          }, x[1]);
        })
      ) : null,
      h("div", { key: "list", className: "iwb-shelf-list" }, tab === "online" ? onlineList : localListWithMore)
    ]),
    preview ? h("div", {
      key: "preview-modal",
      className: "iwb-modal-overlay",
      onMouseDown: function(e) {
        if (e.target === e.currentTarget && !previewBusy) setPreview(null);
      }
    }, h("div", { className: "iwb-modal iwb-preview-modal", ref: previewDialogRef, tabIndex: -1, role: "dialog", "aria-modal": true, "aria-labelledby": "iwb-shelf-preview-title" }, [
      h("div", { key: "head", className: "iwb-modal-head" }, [
        h("div", { key: "t" }, [
          h("div", { key: "a", id: "iwb-shelf-preview-title", className: "iwb-modal-title" }, preview.name || "\u7D20\u6750\u9884\u89C8"),
          h("div", { key: "b", className: "iwb-modal-sub" }, [preview.kindLabel].concat(preview.tags || []).filter(Boolean).join(" \xB7 "))
        ]),
        h("button", {
          key: "x",
          type: "button",
          className: "iwb-icon-btn",
          "aria-label": "\u5173\u95ED\u7D20\u6750\u9884\u89C8",
          title: "\u5173\u95ED",
          onClick: function() {
            if (!previewBusy) setPreview(null);
          }
        }, h(Icon, { name: "x", size: 18 }))
      ]),
      h("div", { key: "body", className: "iwb-modal-body iwb-preview-body" }, [
        h(
          "div",
          { key: "img", className: "iwb-preview-img" },
          h(ZoomableImage, { path: preview.path, alt: preview.name || "", kind: preview.virtual === "online" ? "gallery" : "app" })
        ),
        preview.description ? h("div", { key: "desc", className: "iwb-preview-desc" }, preview.description) : null
      ]),
      h("div", { key: "foot", className: "iwb-modal-foot" }, [
        h("div", { key: "note", className: "iwb-foot-note" }, preview.virtual === "online" ? "\u786E\u8BA4\u540E\u4E0B\u8F7D\u4E3A\u4E34\u65F6\u53C2\u8003\u5E76\u52A0\u5165\u5F53\u524D\u69FD\u4F4D" : "\u786E\u8BA4\u540E\u52A0\u5165\u5F53\u524D\u69FD\u4F4D"),
        h("div", { key: "actions", className: "iwb-row" }, [
          h("button", { key: "cancel", type: "button", className: "iwb-btn", disabled: previewBusy, onClick: function() {
            setPreview(null);
          } }, "\u53D6\u6D88"),
          h("button", { key: "ok", type: "button", className: "iwb-btn primary", disabled: previewBusy, onClick: confirmPreview }, previewBusy ? "\u52A0\u5165\u4E2D\u2026" : "\u4F7F\u7528\u5E76\u52A0\u5165\u300C" + slotLabel(targetSlot) + "\u300D")
        ])
      ])
    ])) : null
  ]);
}

// src/client/workbench/SlotGrid.js
function SlotGrid(props) {
  const modeDef = props.modeDef;
  const slots = props.slots;
  const targetSlot = props.targetSlot;
  const setTargetSlot = props.setTargetSlot;
  const onRemove = props.onRemove;
  const onUploadFiles = props.onUploadFiles;
  const refCount = props.refCount;
  const maxRefs = props.maxRefs || MAX_REFS;
  const simple = !!props.simple;
  const hasShelf = !!props.hasShelf;
  const onAnalyzeRefs = props.onAnalyzeRefs;
  const required = modeDef.required || [];
  const requiredAny = modeDef.requiredAny || [];
  const allSlots = modeDef.slots || [];
  const primarySlots = simple ? (function() {
    const req = allSlots.filter(function(s) {
      return required.indexOf(s) >= 0 || requiredAny.indexOf(s) >= 0;
    });
    return req.length ? req : allSlots.slice(0, 1);
  })() : allSlots;
  const optionalSlots = simple ? allSlots.filter(function(s) {
    return primarySlots.indexOf(s) < 0;
  }) : [];
  const optionalCount = optionalSlots.reduce(function(n, s) {
    return n + (slots[s] && slots[s].length || 0);
  }, 0);
  const roleList = props.roles || [];
  const roleBindings = [];
  const associatedRoleIds = {};
  allSlots.forEach(function(s) {
    (slots[s] || []).forEach(function(r) {
      if (r && r.type === "role" && r.roleId && !associatedRoleIds[r.roleId]) {
        associatedRoleIds[r.roleId] = true;
        roleBindings.push(r.roleId);
      }
    });
  });
  const roleSelectedTotal = allSlots.reduce(function(n, s) {
    return n + (slots[s] || []).filter(function(r) {
      return r && r.type === "role";
    }).length;
  }, 0);
  const allRolesAssociated = roleList.length > 0 && roleList.every(function(r) {
    return associatedRoleIds[r.id];
  });
  const rolePicker = allSlots.indexOf("character") >= 0 ? h("div", { key: "role-picker", className: "iwb-role-assoc" }, [
    h("span", { key: "l", className: "iwb-role-assoc-label" }, "\u5173\u8054\u89D2\u8272"),
    h("select", {
      key: "s",
      className: "iwb-input iwb-role-assoc-select",
      value: "",
      disabled: roleList.length === 0 || allRolesAssociated,
      title: allRolesAssociated ? "\u89D2\u8272\u5E93\u4E2D\u7684\u89D2\u8272\u90FD\u5DF2\u5173\u8054" : "\u6DFB\u52A0\u89D2\u8272\u5E93\u4E2D\u7684\u89D2\u8272\uFF0C\u652F\u6301\u591A\u89D2\u8272\u540C\u6846",
      onChange: function(ev) {
        const next = ev.target.value;
        if (!next) return;
        props.onSelectRole && props.onSelectRole(next);
      }
    }, [
      h("option", { key: "none", value: "" }, roleList.length ? allRolesAssociated ? "\u5DF2\u5173\u8054\u5168\u90E8\u89D2\u8272" : roleBindings.length ? "\uFF0B \u6DFB\u52A0\u89D2\u8272" : "\u9009\u62E9\u89D2\u8272" : "\u89D2\u8272\u5E93\u6682\u65E0\u89D2\u8272")
    ].concat(roleList.map(function(r) {
      const hasRef = rolePrimaryRefOf(r);
      const count = Number(r.refsCount) || (Array.isArray(r.refs) ? r.refs.length : 0) || (hasRef ? 1 : 0);
      const linked = !!associatedRoleIds[r.id];
      return h("option", { key: r.id, value: r.id, disabled: linked }, r.name + (count ? "\uFF08" + count + " \u5F20\u53C2\u8003\u56FE\uFF09" : "\uFF08\u65E0\u53C2\u8003\u56FE\uFF09") + (linked ? " \xB7 \u5DF2\u5173\u8054" : ""));
    }))),
    roleBindings.length ? h("span", { key: "h", className: "iwb-role-assoc-hint" }, "\u5DF2\u5173\u8054 " + roleBindings.length + " \u4E2A\u89D2\u8272 \xB7 \u5171\u542F\u7528 " + roleSelectedTotal + " \u5F20\u53C2\u8003") : h("span", { key: "h", className: "iwb-role-assoc-hint" }, "\u53EF\u9009\uFF1A\u6DFB\u52A0\u89D2\u8272\u540E\u4FDD\u6301\u4EBA\u7269\u957F\u76F8\u4E00\u81F4\uFF0C\u652F\u6301\u591A\u89D2\u8272\u540C\u6846"),
    props.hasSavedRolePlan ? h("button", {
      key: "restore",
      type: "button",
      className: "iwb-btn tiny iwb-role-restore-btn",
      title: "\u6062\u590D\u5F53\u524D\u6A21\u5F0F\u4E0A\u6B21\u4FDD\u5B58\u7684\u89D2\u8272\u53C2\u8003\u65B9\u6848",
      onClick: function(ev) {
        ev.stopPropagation();
        props.onRestoreRolePlan && props.onRestoreRolePlan();
      }
    }, "\u6062\u590D\u4E0A\u6B21\u65B9\u6848") : null
  ]) : null;
  const headerSub = simple ? requiredAny.length ? "\u81F3\u5C11\u9009\u62E9 1 \u4E2A\uFF1A" + requiredAny.map(slotLabel).join(" / ") : (required.length ? "\u5FC5\u586B\uFF1A" + required.map(slotLabel).join("\u3001") : "\u53EF\u9009\u53C2\u8003") + (refCount ? " \xB7 \u5DF2\u9009 " + refCount + " \u5F20" : "") : "\u5171 " + refCount + " / " + maxRefs + " \u5F20";
  function renderRoleBinding(roleId, selectedItems) {
    const role = roleList.find(function(r) {
      return r.id === roleId;
    });
    if (!role) return null;
    const allRefs = sortedRoleRefsClient(role);
    if (!allRefs.length) return null;
    const selectedIds = {};
    selectedItems.forEach(function(r) {
      if (r && r.refId) selectedIds[r.refId] = true;
    });
    const activeCount = allRefs.filter(function(ref) {
      return selectedIds[ref.id];
    }).length;
    const smartIds = smartRoleRefsClient(role, modeDef.id || "").map(function(ref) {
      return ref.id;
    });
    const smartSame = activeCount === smartIds.length && smartIds.every(function(id) {
      return selectedIds[id];
    });
    const allSame = allRefs.length > 0 && activeCount === allRefs.length;
    const isMainRole = roleBindings[0] === roleId;
    return h("div", { key: "role-binding:" + roleId, className: "iwb-role-binding" }, [
      h("div", { key: "hd", className: "iwb-role-binding-head" }, [
        h("div", { key: "t", className: "iwb-role-binding-title" }, [
          h("span", { key: "n", className: "iwb-role-binding-name" }, role.name || "\u672A\u547D\u540D\u89D2\u8272"),
          h("span", { key: "tag", className: cx("iwb-role-binding-role-tag", isMainRole && "main") }, isMainRole ? "\u4E3B\u89D2" : "\u914D\u89D2"),
          h("span", { key: "c", className: "iwb-role-binding-count" }, "\u542F\u7528 " + activeCount + " / " + allRefs.length + " \u5F20")
        ]),
        h("div", { key: "a", className: "iwb-role-binding-actions" }, [
          !isMainRole ? h("button", {
            key: "main",
            type: "button",
            className: "iwb-role-bind-action",
            title: "\u8BBE\u4E3A\u4E3B\u89D2\uFF1A\u591A\u89D2\u8272\u540C\u6846\u65F6\u4F18\u5148\u4F5C\u4E3A\u753B\u9762\u4E3B\u4F53",
            onClick: function(ev) {
              ev.stopPropagation();
              props.onSetPrimaryRole && props.onSetPrimaryRole(roleId);
            }
          }, "\u8BBE\u4E3A\u4E3B\u89D2") : null,
          h("button", {
            key: "smart",
            type: "button",
            className: cx("iwb-role-bind-action", smartSame && "active"),
            title: "\u6309\u5F53\u524D\u6A21\u5F0F\u9009\u62E9\u4E3B\u53C2\u8003 + \u4E92\u8865\u53C2\u8003\uFF0C\u9ED8\u8BA4\u4E0D\u542B\u8868\u60C5 / \u8F6C\u9762\u677F\u8BBE\u5B9A\u56FE",
            onClick: function(ev) {
              ev.stopPropagation();
              props.onApplyRoleSelection && props.onApplyRoleSelection(roleId, "smart");
            }
          }, "\u667A\u80FD\u63A8\u8350"),
          h("button", {
            key: "all",
            type: "button",
            className: cx("iwb-role-bind-action", allSame && "active"),
            title: "\u542F\u7528\u8BE5\u89D2\u8272\u5168\u90E8\u53C2\u8003\u56FE\uFF08\u53D7\u5355\u6B21\u53C2\u8003\u56FE\u4E0A\u9650\u7EA6\u675F\uFF09",
            onClick: function(ev) {
              ev.stopPropagation();
              props.onApplyRoleSelection && props.onApplyRoleSelection(roleId, "all");
            }
          }, "\u5168\u90E8"),
          h("button", {
            key: "x",
            type: "button",
            className: "iwb-icon-btn tiny",
            title: "\u53D6\u6D88\u5173\u8054\u89D2\u8272",
            "aria-label": "\u53D6\u6D88\u5173\u8054\u89D2\u8272",
            onClick: function(ev) {
              ev.stopPropagation();
              props.onRemoveRole && props.onRemoveRole(roleId);
            }
          }, h(Icon, { name: "x", size: 12 }))
        ])
      ]),
      h("div", { key: "note", className: "iwb-role-binding-note" }, (isMainRole ? "\u4E3B\u89D2\u4F18\u5148\u4F5C\u4E3A\u753B\u9762\u4E3B\u4F53\uFF1B" : "") + "\u70B9\u51FB\u7F29\u7565\u56FE\u5207\u6362\u672C\u6B21\u662F\u5426\u4F7F\u7528\uFF0C\u4E0D\u4F1A\u5220\u9664\u89D2\u8272\u8D44\u4EA7"),
      h("div", { key: "grid", className: "iwb-role-binding-grid" }, allRefs.map(function(ref) {
        const on = !!selectedIds[ref.id];
        const sheet = roleRefIsSheetClient(ref);
        const hint = roleRefUseHintClient(ref);
        return h("button", {
          key: ref.id,
          type: "button",
          className: cx("iwb-role-binding-tile", on && "active", ref.primary && "primary", sheet && "sheet"),
          "aria-pressed": on,
          "aria-label": (ref.label || ref.refRole || "\u53C2\u8003\u56FE") + (on ? "\uFF0C\u5DF2\u542F\u7528" : "\uFF0C\u672A\u542F\u7528"),
          title: hint.label + " \xB7 " + hint.description,
          onClick: function(ev) {
            ev.stopPropagation();
            props.onToggleRoleRef && props.onToggleRoleRef(roleId, ref);
          }
        }, [
          h("div", { key: "im", className: "iwb-role-binding-thumb" }, [
            h(Img, { key: "i", path: roleRefPath(roleId, ref.id), alt: ref.label || ref.refRole || role.name || "" }),
            h("span", { key: "chk", className: "iwb-role-binding-check" }, on ? h(Icon, { name: "check", size: 10 }) : null),
            ref.primary ? h("span", { key: "p", className: "iwb-role-binding-primary" }, "\u4E3B") : null,
            sheet ? h("span", { key: "s", className: "iwb-role-binding-sheet" }, "\u8BBE\u5B9A\u56FE") : null
          ]),
          h("div", { key: "meta", className: "iwb-role-binding-meta" }, [
            h("span", { key: "l", className: "iwb-role-binding-label" }, ref.label || ref.refRole || "\u53C2\u8003\u56FE"),
            h("span", { key: "k", className: "iwb-role-binding-kind" }, roleRefKindLabelClient(ref))
          ])
        ]);
      }))
    ]);
  }
  function renderSlot(slot) {
    const list = slots[slot] || [];
    const isReq = required.indexOf(slot) >= 0 || requiredAny.indexOf(slot) >= 0;
    const def = SLOT_DEFS[slot] || { label: slot, hint: "" };
    const compactEmpty = !simple && list.length === 0;
    const roleGroups = {};
    const roleOrder = [];
    const otherRefs = [];
    list.forEach(function(r) {
      if (r && r.type === "role" && r.roleId && roleList.some(function(role) {
        return role.id === r.roleId;
      })) {
        if (!roleGroups[r.roleId]) {
          roleGroups[r.roleId] = [];
          roleOrder.push(r.roleId);
        }
        roleGroups[r.roleId].push(r);
      } else {
        otherRefs.push(r);
      }
    });
    const refNodes = roleOrder.map(function(roleId) {
      return renderRoleBinding(roleId, roleGroups[roleId]);
    }).filter(Boolean).concat(otherRefs.map(function(r) {
      return h("div", { key: r.uid, className: "iwb-ref-card" }, [
        h("div", { key: "im", className: "iwb-ref-thumb" }, h(Img, { path: r.path, alt: r.name || r.label || "" })),
        h("div", { key: "tx", className: "iwb-ref-text" }, [
          h("div", { key: "n", className: "iwb-ref-name" }, r.type === "role" ? r.label || r.refRole || r.name || "\u89D2\u8272\u53C2\u8003" : r.name || r.label || "\u53C2\u8003\u56FE"),
          h("div", { key: "s", className: "iwb-ref-sub" }, r.online ? "\u5728\u7EBF\u53C2\u8003 \xB7 \u4E34\u65F6" : r.type === "role" ? "\u89D2\u8272\u5E93" + (r.name ? " \xB7 " + r.name : "") + (r.primary ? " \xB7 \u4E3B\u53C2\u8003" : "") : r.type === "library" ? CAT_LABELS[r.category] || "\u672C\u5730\u7D20\u6750" : r.type === "history" ? "\u751F\u6210\u7ED3\u679C" : "\u4E0A\u4F20\u56FE\u7247"),
          r.type !== "role" && props.onAnalyzeRef ? h("button", {
            key: "ai",
            type: "button",
            className: "iwb-ref-ai",
            title: "\u8BA9 DSH \u89C6\u89C9\u6A21\u578B\u5206\u6790\u8FD9\u5F20\u53C2\u8003\u56FE\uFF1A\u62C6\u89E3\u753B\u9762\u3001\u751F\u6210\u63D0\u793A\u8BCD\u3001\u5EFA\u8BAE\u6A21\u5F0F\u4E0E\u753B\u98CE",
            onClick: function(ev) {
              ev.stopPropagation();
              props.onAnalyzeRef(slot, r);
            }
          }, [h(Icon, { key: "i", name: "sparkles", size: 10 }), "AI \u7406\u89E3"]) : null
        ]),
        h("button", {
          key: "x",
          type: "button",
          className: "iwb-ref-remove",
          title: "\u79FB\u9664",
          onClick: function(ev) {
            ev.stopPropagation();
            onRemove(slot, r.uid);
          }
        }, h(Icon, { name: "x", size: 12 }))
      ]);
    }));
    const uploadInput = h("input", {
      key: "i",
      type: "file",
      accept: "image/*",
      multiple: false,
      style: { display: "none" },
      onChange: function(ev) {
        const files = ev.target.files ? Array.from(ev.target.files) : [];
        ev.target.value = "";
        if (files.length) onUploadFiles(files, slot);
      }
    });
    return h("div", {
      key: slot,
      role: "button",
      tabIndex: 0,
      "aria-pressed": targetSlot === slot,
      "aria-label": def.label + "\u53C2\u8003\u69FD\u4F4D" + (isReq ? "\uFF08\u5FC5\u586B\uFF09" : "") + (list.length ? "\uFF0C\u5DF2\u653E " + list.length + " \u5F20" : ""),
      className: cx("iwb-slot", targetSlot === slot && "active", simple && isReq && "required", compactEmpty && "compact"),
      title: compactEmpty ? "\u70B9\u51FB\u9009\u4E2D\u69FD\u4F4D\uFF0C\u518D\u4ECE\u5DE6\u4FA7\u6DFB\u52A0\u7D20\u6750\uFF1B\u4E5F\u53EF\u4EE5\u76F4\u63A5\u4E0A\u4F20" : "",
      onClick: function() {
        setTargetSlot(slot);
      },
      onKeyDown: function(ev) {
        if (ev.target !== ev.currentTarget) return;
        if (ev.key === "Enter" || ev.key === " ") {
          ev.preventDefault();
          setTargetSlot(slot);
        }
      }
    }, [
      h("div", { key: "hd", className: "iwb-slot-head" }, [
        h("span", { key: "l", className: "iwb-slot-label" }, def.label),
        h("span", { key: "r", className: cx("iwb-slot-badge", isReq ? "req" : "") }, isReq ? requiredAny.indexOf(slot) >= 0 && requiredAny.length > 1 ? "\u4EFB\u9009" : "\u5FC5\u586B" : "\u53EF\u9009"),
        h("span", { key: "c", className: "iwb-slot-count" }, String(list.length))
      ]),
      simple || compactEmpty ? null : h("div", { key: "hint", className: "iwb-slot-hint" }, def.hint),
      list.length > 0 ? h("div", { key: "refs", className: "iwb-ref-list" }, refNodes) : simple && isReq ? h("label", { key: "upload", className: "iwb-slot-upload", onClick: function(ev) {
        ev.stopPropagation();
      } }, [
        h(Icon, { key: "i", name: "upload", size: 18 }),
        h("span", { key: "t" }, slot === "base" ? "\u4E0A\u4F20\u539F\u56FE" : "\u4E0A\u4F20" + def.label),
        hasShelf ? h("span", { key: "s", className: "iwb-slot-upload-sub" }, "\u6216\u4ECE\u5DE6\u4FA7\u7D20\u6750\u9009\u62E9") : null,
        uploadInput
      ]) : compactEmpty ? h("label", { key: "empty", className: "iwb-slot-empty compact-add", onClick: function(ev) {
        ev.stopPropagation();
      } }, [
        h(Icon, { key: "i", name: "upload", size: 12 }),
        h("span", { key: "t" }, "\u6DFB\u52A0\u56FE\u7247"),
        uploadInput
      ]) : h("div", { key: "empty", className: "iwb-slot-empty" }, [
        h("span", { key: "t" }, slot === "base" ? "\u5C1A\u672A\u653E\u5165\u539F\u56FE" : "\u70B9\u51FB\u5DE6\u4FA7\u7D20\u6750\u6DFB\u52A0\uFF0C\u6216"),
        h("label", { key: "u", className: "iwb-link", onClick: function(ev) {
          ev.stopPropagation();
        } }, ["\u4E0A\u4F20\u56FE\u7247", uploadInput])
      ])
    ]);
  }
  const analyzableRefs = [];
  allSlots.forEach(function(s) {
    (slots[s] || []).forEach(function(r) {
      if (r && r.type !== "role") analyzableRefs.push(r);
    });
  });
  return h("div", { className: "iwb-slots-wrap" }, [
    h("div", { key: "head", className: "iwb-section-head" }, [
      h("div", { key: "l" }, [
        h("span", { key: "a", className: "iwb-section-title" }, simple ? requiredAny.length ? "\u4E3B\u4F53\u53C2\u8003" : "\u4E0A\u4F20\u53C2\u8003\u56FE" : "\u53C2\u8003\u69FD\u4F4D"),
        h("span", { key: "b", className: "iwb-section-sub" }, headerSub)
      ]),
      h("div", { key: "r", className: "iwb-target-hint" }, [
        analyzableRefs.length >= 2 && onAnalyzeRefs ? h("button", {
          key: "batch-ai",
          type: "button",
          className: "iwb-btn tiny",
          title: "\u4E00\u6B21\u7406\u89E3\u5F53\u524D\u6240\u6709\u975E\u89D2\u8272\u53C2\u8003\u56FE\u5E76\u6C47\u603B\uFF08\u6700\u591A 8 \u5F20\uFF09",
          onClick: function(ev) {
            ev.stopPropagation();
            onAnalyzeRefs(analyzableRefs);
          }
        }, [h(Icon, { key: "i", name: "sparkles", size: 11 }), "\u6279\u91CF\u7406\u89E3"]) : null,
        " \u5F53\u524D\u6DFB\u52A0\uFF1A",
        h("b", { key: "b" }, slotLabel(targetSlot))
      ])
    ]),
    rolePicker,
    h("div", { key: "grid", className: cx("iwb-slot-grid", simple && primarySlots.length === 1 && "single") }, primarySlots.map(renderSlot)),
    optionalSlots.length ? h("details", { key: "more", className: "iwb-slot-more" }, [
      h("summary", { key: "s" }, "\u66F4\u591A\u53C2\u8003\u7D20\u6750\uFF08\u53EF\u9009\uFF09" + (optionalCount ? " \xB7 \u5DF2\u9009 " + optionalCount + " \u5F20" : "")),
      h("div", { key: "g", className: "iwb-slot-grid" }, optionalSlots.map(renderSlot))
    ]) : null
  ]);
}

// src/client/workbench/WorkbenchMiscActions.js
function createWorkbenchMiscActions(ctx) {
  const { applyRoleMutation, baselineBusyRef, compareA, countRefsInSlots, drafts, effectiveMode, findModeDef: findModeDef2, loadAll, maxRefs, mode, modes, prompt, refreshLibrary, roleAssociated, roleRefsForSlots, saveRolePlanForMode, setCompareA, setCompareB, setDrafts, setEditKind, setMode, setPrompt, setRoleRefTarget, setSlots, setState, setStyle, setTargetSlot, setWorkspace, showToast, slots, slotsRef } = ctx;
  function onSavedConfig(cfg) {
    setState(function(prev) {
      if (!prev) return prev;
      const nextId = cfg && cfg.activeProvider || prev.providerId;
      const desc = (prev.providers || []).find(function(p) {
        return p.id === nextId;
      }) || {};
      const cap = desc.capabilities || {};
      const fallbackBackgrounds = cap.supportsTransparent === false ? ["opaque", "auto"] : ["opaque", "transparent", "auto"];
      const nextOptions = Object.assign({}, prev.options || {}, {
        resolutions: Array.isArray(cap.resolutions) && cap.resolutions.length ? cap.resolutions : RESOLUTIONS,
        aspects: Array.isArray(cap.aspects) && cap.aspects.length ? cap.aspects : ASPECTS,
        outputFormats: Array.isArray(cap.outputFormats) && cap.outputFormats.length ? cap.outputFormats : ["png", "jpeg"],
        backgrounds: Array.isArray(cap.backgrounds) && cap.backgrounds.length ? cap.backgrounds : fallbackBackgrounds,
        supportsTransparent: cap.supportsTransparent !== false,
        maxRefs: Math.max(1, Math.round(Number(cap.maxRefs) || MAX_REFS)),
        maxImagesPerRequest: Math.max(1, Math.round(Number(cap.maxImagesPerRequest) || 1))
      });
      return Object.assign({}, prev, { config: cfg, providerId: nextId, options: nextOptions });
    });
  }
  function onStorageSaved() {
    appBlobCache.clear();
    galleryBlobCache.clear();
    loadAll();
  }
  function useRoleInCreate(role) {
    if (!role) return;
    const refs = roleRefsForSlots(role, "character", "character");
    if (refs.length === 0) {
      showToast("\u89D2\u8272\u8FD8\u6CA1\u6709\u53C2\u8003\u56FE\uFF1A\u5148\u5728\u89D2\u8272\u5E93\u6DFB\u52A0\u53C2\u8003\u56FE", "error");
      return;
    }
    const prev = slotsRef.current || slots;
    saveRolePlanForMode(effectiveMode, prev);
    let next;
    if (roleAssociated(prev, role.id)) {
      next = promoteRoleInSlots(prev, role.id, "character");
    } else {
      const available = Math.max(0, maxRefs - countRefsInSlots(prev));
      if (available <= 0) {
        showToast("\u5F53\u524D\u53C2\u8003\u56FE\u5DF2\u5360\u6EE1 " + maxRefs + " \u5F20\uFF0C\u8BF7\u5148\u79FB\u9664\u5176\u4ED6\u53C2\u8003", "error");
        return;
      }
      const picks = refs.slice(0, available);
      const items = picks.map(function(ref) {
        return roleRefToSlotItem(role, ref, "character");
      });
      next = promoteRoleInSlots(insertRoleItemsInSlots(prev, role.id, "character", items), role.id, "character");
    }
    if (mode !== "character") {
      setDrafts(function(prevDrafts) {
        return Object.assign({}, prevDrafts, { [mode]: prompt });
      });
      const def = findModeDef2(modes, "character");
      setMode("character");
      setEditKind("edit");
      setPrompt(drafts.character !== void 0 ? drafts.character : def.prompt || "");
      setStyle("");
    }
    slotsRef.current = next;
    setSlots(next);
    saveRolePlanForMode("character", next);
    setTargetSlot("character");
    setWorkspace("create");
    showToast("\u5DF2\u628A\u89D2\u8272\u300C" + role.name + "\u300D\u5E26\u5165\u89D2\u8272\u51FA\u6F14\u6A21\u5F0F\uFF0C\u5F53\u524D\u542F\u7528 " + refs.length + " \u5F20\u53C2\u8003\u56FE", "success");
  }
  function downloadHistoryRecord(record) {
    if (!record || !record.files || !record.files[0]) return;
    const link = document.createElement("a");
    link.href = historyImagePath(record.id, 0);
    link.download = `dsh-image-${String(record.id).slice(-12)}${resultFileExt(record)}`;
    link.rel = "noopener";
    document.body.appendChild(link);
    link.click();
    link.remove();
  }
  function compareHistoryRecord(record) {
    if (!record) return;
    if (!compareA) {
      setCompareA(record);
      showToast("\u5DF2\u9009\u62E9 A\uFF0C\u518D\u70B9\u53E6\u4E00\u6761\u7ED3\u679C\u7684\u300C\u5BF9\u6BD4\u300D\u5F00\u59CB\u5BF9\u6BD4", "info");
      return;
    }
    if (compareA.id === record.id) {
      setCompareA(null);
      showToast("\u5DF2\u53D6\u6D88\u5BF9\u6BD4\u9009\u62E9", "info");
      return;
    }
    setCompareB(record);
  }
  function closeCompare() {
    setCompareA(null);
    setCompareB(null);
  }
  function handleAssetSaved() {
    refreshLibrary();
  }
  function handleRoleRefSaved(role) {
    if (role) applyRoleMutation({ role });
  }
  async function adoptHistoryBaseline(record, roleId, defaults) {
    if (!record || !roleId || baselineBusyRef.current) return;
    baselineBusyRef.current = true;
    try {
      const d = defaults || baselineDefaultsForRecord(record);
      const label = String(d.label || "\u57FA\u51C6\u53C2\u8003").slice(0, 80);
      const res = await apiPost("/roles/" + encodeURIComponent(roleId) + "/refs/from-history", {
        historyId: record.id,
        index: 0,
        name: label,
        label,
        refRole: d.refRole || "\u53C2\u8003\u56FE",
        primary: true,
        source: "history",
        note: "\u4ECE\u751F\u6210\u7ED3\u679C\u91C7\u7EB3\u4E3A\u89D2\u8272\u57FA\u51C6"
      });
      if (res && res.role) {
        applyRoleMutation({ role: res.role });
        showToast("\u5DF2\u8BBE\u4E3A\u89D2\u8272\u300C" + (res.role.name || "") + "\u300D\u7684\u65B0\u57FA\u51C6", "success");
      }
    } catch (e) {
      showToast("\u8BBE\u4E3A\u89D2\u8272\u57FA\u51C6\u5931\u8D25\uFF1A" + String(e && e.message || e), "error");
    } finally {
      baselineBusyRef.current = false;
    }
  }
  function setHistoryAsBaseline(record) {
    if (!record) return;
    const groups = roleUsageOfRecord(record);
    const mainGroup = groups.find(function(g) {
      return g.main;
    }) || groups[0];
    const defaults = baselineDefaultsForRecord(record);
    if (groups.length === 1 && mainGroup && mainGroup.roleId) {
      adoptHistoryBaseline(record, mainGroup.roleId, defaults);
      return;
    }
    setRoleRefTarget({
      record,
      mode: "baseline",
      defaultRoleId: mainGroup && mainGroup.roleId,
      defaultRefRole: defaults.refRole,
      defaultLabel: defaults.label
    });
  }
  return { onSavedConfig, onStorageSaved, useRoleInCreate, downloadHistoryRecord, compareHistoryRecord, closeCompare, handleAssetSaved, handleRoleRefSaved, adoptHistoryBaseline, setHistoryAsBaseline };
}

// src/client/workbench/WorkbenchHistoryActions.js
function createWorkbenchHistoryActions(ctx) {
  const { activeSessionId, aspects, drafts, editKind, effectiveMode, findModeDef: findModeDef2, genConfirm, historyFavOnly, job, mode, modes, options, prompt, refreshHistory, resolutions, setAspect, setDrafts, setEditKind, setHistory, setHistoryView, setJob, setMode, setPrompt, setRequirementEdits, setResolution, setSlots, setStyle, setTargetSlot, setTransparent, setWorkspace, showToast } = ctx;
  function reuseRecord(record) {
    if (!record || !record.files || !record.files[0]) return;
    if (mode !== "edit" || editKind !== "edit") {
      setDrafts(function(prev) {
        return Object.assign({}, prev, { [effectiveMode]: prompt });
      });
      const def = findModeDef2(modes, "edit");
      setEditKind("edit");
      setMode("edit");
      setPrompt(drafts.edit !== void 0 ? drafts.edit : def.prompt || "");
      setStyle("");
    }
    const ref = {
      uid: "history:" + record.id + ":0",
      type: "history",
      historyId: record.id,
      index: 0,
      name: "\u4E0A\u4E00\u8F6E\u751F\u6210\u7ED3\u679C",
      label: "\u4E0A\u4E00\u8F6E\u7ED3\u679C",
      path: historyImagePath(record.id, 0)
    };
    setSlots(function(prev) {
      return Object.assign({}, prev, { base: [Object.assign({}, ref, { role: "base" })] });
    });
    setTargetSlot("base");
    showToast("\u5DF2\u653E\u5165\u300C\u539F\u56FE\u300D\u69FD\u4F4D\uFF0C\u53EF\u4EE5\u7EE7\u7EED\u4FEE\u6539", "success");
  }
  async function toggleHistoryFavorite(record) {
    if (!record) return;
    try {
      const res = await apiPost("/history/" + encodeURIComponent(record.id) + "/favorite", { favorite: !record.favorite });
      const updated = res && res.record;
      if (updated) {
        setHistoryView(function(prev) {
          return prev.map(function(x) {
            return x.id === record.id ? Object.assign({}, x, updated) : x;
          });
        });
        setHistory(function(prev) {
          return prev.map(function(x) {
            return x.id === record.id ? Object.assign({}, x, updated) : x;
          });
        });
        if (historyFavOnly && !updated.favorite) refreshHistory();
      } else {
        refreshHistory();
      }
      showToast(updated && updated.favorite ? "\u5DF2\u6536\u85CF\u8FD9\u6761\u751F\u6210\u8BB0\u5F55" : "\u5DF2\u53D6\u6D88\u6536\u85CF", "success");
    } catch (e) {
      showToast("\u64CD\u4F5C\u5931\u8D25\uFF1A" + String(e.message || e), "error");
    }
  }
  async function deleteHistoryRecord(record) {
    if (!record) return;
    try {
      await apiDelete("/history/" + encodeURIComponent(record.id));
      setHistory(function(prev) {
        return prev.filter(function(x) {
          return x.id !== record.id;
        });
      });
      await refreshHistory();
      showToast("\u5DF2\u5220\u9664\u5386\u53F2\u8BB0\u5F55\uFF0C\u56FE\u7247\u5DF2\u79FB\u5165\u56DE\u6536\u7AD9", "success");
    } catch (e) {
      showToast("\u5220\u9664\u5931\u8D25\uFF1A" + String(e.message || e), "error");
    }
  }
  function reuseParams(record) {
    if (!record) return;
    const rawMode = record.mode === "style" ? "style" : record.mode || "free";
    const legacySheet = rawMode === "sheet";
    const nextMode = rawMode === "style" ? "edit" : isSelectableMode(rawMode) && !legacySheet ? rawMode : "free";
    setDrafts(function(prev) {
      return Object.assign({}, prev, { [effectiveMode]: prompt });
    });
    setEditKind(rawMode === "style" ? "style" : "edit");
    setMode(nextMode);
    setPrompt(record.prompt || "");
    setStyle(record.style || "");
    setRequirementEdits(function(prev) {
      const next = Object.assign({}, prev);
      const reqKey = rawMode === "style" ? "style" : nextMode;
      if (record.requirement !== void 0) next[reqKey] = record.requirement || (legacySheet ? FALLBACK_MODES.sheet.requirement || "" : "");
      else if (legacySheet) next[reqKey] = FALLBACK_MODES.sheet.requirement || "";
      else delete next[reqKey];
      return next;
    });
    if (record.aspect && aspects.indexOf(record.aspect) >= 0) setAspect(record.aspect);
    if (record.resolution && resolutions.indexOf(record.resolution) >= 0) setResolution(record.resolution);
    setTransparent(record.background === "transparent" && options.supportsTransparent !== false);
    setWorkspace("create");
    showToast(
      legacySheet ? "\u65E7\u7248\u300C\u8BBE\u5B9A\u56FE / \u4E09\u89C6\u56FE\u300D\u6A21\u5F0F\u5DF2\u4E0B\u7EBF\uFF0C\u5DF2\u6309\u81EA\u7531\u521B\u4F5C\u590D\u7528\u63D0\u793A\u8BCD\u4E0E\u53C2\u6570" : record.refs && record.refs.length ? "\u5DF2\u590D\u7528\u53C2\u6570\uFF1B\u53C2\u8003\u56FE\u9700\u8981\u91CD\u65B0\u9009\u62E9" : "\u5DF2\u590D\u7528\u63D0\u793A\u8BCD\u4E0E\u53C2\u6570",
      "success"
    );
  }
  async function retryHistoryRecord(record, overridePrompt) {
    if (!record) return;
    if (job && (job.status === "running" || job.status === "submitting")) {
      showToast("\u5DF2\u6709\u751F\u6210\u4EFB\u52A1\u8FDB\u884C\u4E2D\uFF0C\u8BF7\u7A0D\u5019", "error");
      return;
    }
    const promptOverride = typeof overridePrompt === "string" && overridePrompt.trim() ? overridePrompt.trim().slice(0, 4e3) : "";
    setJob({ id: "", status: "submitting", stage: promptOverride ? "\u51C6\u5907\u6309\u5EFA\u8BAE\u91CD\u8DD1\u2026" : "\u51C6\u5907\u91CD\u8BD5\u63D0\u793A\u8BCD\u2026", items: [], count: 1 });
    try {
      const previewRes = await apiPost("/history/" + encodeURIComponent(record.id) + "/retry/preview", {
        sessionId: activeSessionId,
        ...promptOverride ? { prompt: promptOverride } : {}
      });
      if (!previewRes || !previewRes.confirmToken) throw new Error("\u63A5\u53E3\u6CA1\u6709\u8FD4\u56DE\u786E\u8BA4\u4EE4\u724C");
      setJob(null);
      genConfirm.open({
        title: promptOverride ? "\u786E\u8BA4\u6309\u5EFA\u8BAE\u91CD\u8DD1" : "\u786E\u8BA4\u91CD\u8BD5\u4EFB\u52A1",
        subtitle: promptOverride ? "\u5C06\u4F7F\u7528 AI \u8BC4\u56FE\u5EFA\u8BAE\u7684\u63D0\u793A\u8BCD\u91CD\u65B0\u751F\u6210\uFF0C\u8BF7\u6838\u5BF9\u672C\u6B21\u6267\u884C\u7684\u63D0\u793A\u8BCD" : "\u5C06\u4F7F\u7528\u4FDD\u5B58\u7684\u53C2\u6570\u4E0E\u63D0\u793A\u8BCD\u91CD\u65B0\u751F\u6210\uFF0C\u8BF7\u6838\u5BF9\u672C\u6B21\u6267\u884C\u7684\u63D0\u793A\u8BCD",
        preview: previewRes.preview,
        budget: previewRes.budget || null,
        confirmToken: previewRes.confirmToken,
        confirmLabel: promptOverride ? "\u786E\u8BA4\u6309\u5EFA\u8BAE\u91CD\u8DD1" : "\u786E\u8BA4\u91CD\u8BD5",
        note: promptOverride ? "\u6309\u5EFA\u8BAE\u91CD\u8DD1\u4F1A\u91CD\u65B0\u8C03\u7528\u6A21\u578B\u751F\u6210 1 \u5F20\u56FE\u7247\uFF0C\u53EF\u80FD\u4EA7\u751F\u8D39\u7528\u3002" : "\u91CD\u8BD5\u4F1A\u91CD\u65B0\u8C03\u7528\u6A21\u578B\u751F\u6210 1 \u5F20\u56FE\u7247\uFF0C\u53EF\u80FD\u4EA7\u751F\u8D39\u7528\u3002",
        onCancel: function() {
          setJob(null);
          taskStore.set("create", null);
        },
        onConfirm: async function(token, opts) {
          setJob({ id: "", status: "submitting", stage: "\u63D0\u4EA4\u91CD\u8BD5\u4EFB\u52A1\u2026", items: [], count: 1 });
          try {
            const r = await apiPost("/history/" + encodeURIComponent(record.id) + "/retry", { confirmToken: token, sessionId: activeSessionId, budgetOverride: !!(opts && opts.budgetOverride) });
            if (!r || !r.jobId) throw new Error("\u63A5\u53E3\u6CA1\u6709\u8FD4\u56DE\u4EFB\u52A1 ID");
            writeStoredJob(sessionJobKey(ACTIVE_CREATE_JOB_KEY, activeSessionId), { jobId: r.jobId, count: 1, savedAt: Date.now() });
            setJob({ id: r.jobId, status: "running", stage: "\u91CD\u8BD5\u4E2D\u2026", items: [], count: 1 });
            taskStore.set("create", { id: r.jobId, status: "running", stage: "\u91CD\u8BD5\u4E2D\u2026", count: 1, sessionId: activeSessionId });
            showToast("\u5DF2\u63D0\u4EA4\u91CD\u8BD5\u4EFB\u52A1", "info");
          } catch (e) {
            setJob(null);
            taskStore.set("create", null);
            throw e;
          }
        }
      });
    } catch (e) {
      setJob(null);
      taskStore.set("create", null);
      showToast("\u91CD\u8BD5\u51C6\u5907\u5931\u8D25\uFF1A" + String(e && e.message || e), "error");
    }
  }
  return { reuseRecord, toggleHistoryFavorite, deleteHistoryRecord, reuseParams, retryHistoryRecord };
}

// src/client/workbench/WorkbenchCreateActions.js
function createWorkbenchCreateActions(ctx) {
  const { activeRefs, activeSessionId, addRef, aspect, composition, count, defaults, effectiveMode, genConfirm, job, openConversation, projectId, prompt, requirement, resolution, setJob, setUploading, setWorkspace, showToast, slots, style, targetSlot, transparent } = ctx;
  function pickHistoryEntry(record, index) {
    if (!record || !record.files || !record.files[index]) {
      showToast("\u8FD9\u6761\u751F\u6210\u7ED3\u679C\u6CA1\u6709\u53EF\u7528\u56FE\u7247", "error");
      return;
    }
    const prompt2 = String(record.prompt || "").trim();
    const ref = {
      uid: "history:" + record.id + ":" + index,
      type: "history",
      historyId: record.id,
      index,
      name: prompt2 ? prompt2.length > 26 ? prompt2.slice(0, 26) + "\u2026" : prompt2 : "\u751F\u6210\u7ED3\u679C " + (index + 1),
      label: "\u751F\u6210\u7ED3\u679C " + (index + 1),
      description: prompt2,
      path: historyImagePath(record.id, index)
    };
    addRef(targetSlot, ref);
    showToast("\u5DF2\u52A0\u5165\u300C" + slotLabel(targetSlot) + "\u300D\u69FD\u4F4D", "success");
  }
  function markLibraryUsed(category, id) {
    if (!category || !id) return;
    apiPost("/library/" + encodeURIComponent(category) + "/" + encodeURIComponent(id) + "/use", {}).catch(function() {
    });
  }
  function pickEntry(entry) {
    const slot = targetSlot;
    const ref = {
      uid: "library:" + entry.category + ":" + entry.id,
      type: "library",
      category: entry.category,
      id: entry.id,
      file: entry.cover || entry.images && entry.images[0] && entry.images[0].file || "",
      name: entry.name,
      label: entry.name,
      description: entry.description || "",
      path: libraryPath(entry)
    };
    addRef(slot, ref);
    markLibraryUsed(entry.category, entry.id);
  }
  function useLibraryEntry(entry) {
    if (!entry) return;
    const uid = "library:" + entry.category + ":" + entry.id;
    const current = slots[targetSlot] || [];
    if (current.some(function(r) {
      return r.uid === uid;
    })) {
      markLibraryUsed(entry.category, entry.id);
      setWorkspace("create");
      showToast("\u8BE5\u7D20\u6750\u5DF2\u5728\u300C" + slotLabel(targetSlot) + "\u300D\u69FD\u4F4D", "info");
      return;
    }
    pickEntry(entry);
    setWorkspace("create");
    showToast("\u5DF2\u52A0\u5165\u300C" + slotLabel(targetSlot) + "\u300D\u69FD\u4F4D", "success");
  }
  async function pickGallery(item, dataUrl, fileName) {
    try {
      const r = await apiPost("/upload-ref", { name: fileName, dataUrl });
      const slot = targetSlot;
      const ref = {
        uid: "upload:" + r.ref.id,
        type: "upload",
        tmpId: r.ref.id,
        name: item.title || fileName,
        label: item.title || "\u5728\u7EBF\u53C2\u8003",
        description: galRefDescription(item),
        path: r.ref.urlPath,
        online: true
      };
      addRef(slot, ref);
      showToast("\u5DF2\u52A0\u5165\u300C" + slotLabel(slot) + "\u300D\u69FD\u4F4D\uFF08\u5728\u7EBF\u53C2\u8003\u4EC5\u4F5C\u4E34\u65F6\u4F7F\u7528\uFF09", "success");
    } catch (e) {
      showToast("\u6DFB\u52A0\u5728\u7EBF\u53C2\u8003\u5931\u8D25\uFF1A" + String(e.message || e), "error");
    }
  }
  function startFillChat(pending) {
    if (!pending || !String(pending.text || "").trim() && !(pending.fileSpecs && pending.fileSpecs.length)) {
      showToast("\u5148\u586B\u5199\u63D0\u793A\u8BCD\u6216\u6DFB\u52A0\u53C2\u8003\u56FE", "error");
      return;
    }
    if (typeof openConversation !== "function") {
      showToast("\u5F53\u524D\u73AF\u5883\u65E0\u6CD5\u5207\u6362\u5BF9\u8BDD\u9762\u677F\uFF0C\u8BF7\u624B\u52A8\u590D\u5236\u63D0\u793A\u8BCD", "error");
      return;
    }
    requestFillChat(pending, openConversation);
  }
  function fillCurrentToChat() {
    const specs = activeRefs.filter(function(r) {
      return r.path;
    }).map(function(r, i) {
      return { path: r.path, name: (r.role || "ref") + "-" + (i + 1) + "-" + (r.name || "image") };
    });
    const text = composition && composition.fullPrompt || prompt || "";
    startFillChat({ text, fileSpecs: specs });
  }
  function fillRecordToChat(record) {
    if (!record) return;
    const specs = record.files && record.files[0] ? [{ path: historyImagePath(record.id, 0), name: "result-" + String(record.id).slice(-8) }] : [];
    const text = record.fullPrompt || record.apiPrompt || record.prompt || "";
    startFillChat({ text, fileSpecs: specs });
  }
  async function uploadFiles(files, forcedSlot) {
    const list = files || [];
    if (!list.length) return;
    const slot = forcedSlot || targetSlot;
    setUploading(true);
    let added = 0;
    try {
      for (let i = 0; i < list.length; i++) {
        const file = list[i];
        if (!/^image\//.test(file.type)) {
          showToast("\u53EA\u652F\u6301\u56FE\u7247\u6587\u4EF6", "error");
          continue;
        }
        if (file.size > 30 * 1024 * 1024) {
          showToast("\u5355\u5F20\u56FE\u7247\u4E0D\u80FD\u8D85\u8FC7 30MB\uFF1A" + file.name, "error");
          continue;
        }
        try {
          const dataUrl = await prepareReferenceDataUrl(file);
          const r = await apiPost("/upload-ref", { name: file.name, dataUrl });
          const ref = {
            uid: "upload:" + r.ref.id,
            type: "upload",
            tmpId: r.ref.id,
            name: r.ref.name,
            label: r.ref.name,
            path: r.ref.urlPath
          };
          addRef(slot, ref);
          added++;
        } catch (e) {
          showToast("\u4E0A\u4F20\u5931\u8D25\uFF1A" + String(e.message || e), "error");
        }
      }
      if (added) showToast("\u5DF2\u6DFB\u52A0 " + added + " \u5F20\u53C2\u8003\u56FE\u5230\u300C" + slotLabel(slot) + "\u300D", "success");
    } finally {
      setUploading(false);
    }
  }
  async function generate() {
    if (job && (job.status === "running" || job.status === "submitting")) return;
    const validation = composition && composition.validation;
    if (!validation || !validation.ok) {
      showToast(validation && validation.errors && validation.errors[0] || "\u8BF7\u5148\u8865\u5168\u63D0\u793A\u8BCD\u4E0E\u5FC5\u586B\u53C2\u8003\u56FE", "error");
      return;
    }
    const payload = {
      sessionId: activeSessionId,
      mode: effectiveMode,
      prompt,
      requirement,
      style,
      projectId,
      aspect,
      resolution,
      count,
      background: transparent ? "transparent" : defaults.background || "opaque",
      watermark: defaults.watermark !== false,
      refs: activeRefs.map(refPayload)
    };
    setJob({ id: "", status: "submitting", stage: "\u51C6\u5907\u6267\u884C\u63D0\u793A\u8BCD\u2026", items: [], count });
    try {
      const previewRes = await apiPost("/workbench/generate/preview", payload);
      if (!previewRes || !previewRes.confirmToken) throw new Error("\u63A5\u53E3\u6CA1\u6709\u8FD4\u56DE\u786E\u8BA4\u4EE4\u724C");
      setJob(null);
      genConfirm.open({
        title: "\u786E\u8BA4\u672C\u6B21\u751F\u6210",
        subtitle: "\u8BF7\u6838\u5BF9\u5C06\u53D1\u9001\u7ED9\u6A21\u578B\u7684\u63D0\u793A\u8BCD\u4E0E\u53C2\u6570\uFF0C\u786E\u8BA4\u540E\u624D\u4F1A\u63D0\u4EA4\u4EFB\u52A1",
        preview: previewRes.preview,
        budget: previewRes.budget || null,
        confirmToken: previewRes.confirmToken,
        confirmLabel: payload.count > 1 ? "\u786E\u8BA4\u5E76\u751F\u6210 " + payload.count + " \u5F20" : "\u786E\u8BA4\u5E76\u751F\u6210",
        onCancel: function() {
          setJob(null);
          taskStore.set("create", null);
        },
        onConfirm: async function(token, opts) {
          setJob({ id: "", status: "submitting", stage: "\u63D0\u4EA4\u4EFB\u52A1\u2026", items: [], count: payload.count });
          try {
            const r = await apiPost("/workbench/generate", Object.assign({}, payload, { confirmToken: token, budgetOverride: !!(opts && opts.budgetOverride) }));
            if (!r || !r.jobId) throw new Error("\u63A5\u53E3\u6CA1\u6709\u8FD4\u56DE\u4EFB\u52A1 ID");
            writeStoredJob(sessionJobKey(ACTIVE_CREATE_JOB_KEY, activeSessionId), { jobId: r.jobId, count: payload.count, savedAt: Date.now() });
            const nextJob = { id: r.jobId, status: "running", stage: "\u51C6\u5907\u4E2D\u2026", items: [], count: payload.count };
            setJob(nextJob);
            taskStore.set("create", { id: r.jobId, status: "running", stage: "\u51C6\u5907\u4E2D\u2026", count: payload.count, sessionId: activeSessionId });
          } catch (e) {
            setJob(null);
            taskStore.set("create", null);
            throw e;
          }
        }
      });
    } catch (e) {
      setJob(null);
      taskStore.set("create", null);
      showToast("\u51C6\u5907\u751F\u6210\u5931\u8D25\uFF1A" + String(e.message || e), "error");
    }
  }
  async function cancel() {
    if (!job || !job.id) return;
    try {
      await apiPost("/job/cancel", { id: job.id });
      showToast("\u5DF2\u8BF7\u6C42\u53D6\u6D88", "info");
    } catch (e) {
      showToast(String(e.message || e), "error");
    }
  }
  return { pickHistoryEntry, markLibraryUsed, pickEntry, useLibraryEntry, pickGallery, startFillChat, fillCurrentToChat, fillRecordToChat, uploadFiles, generate, cancel };
}

// src/client/workbench/WorkbenchTemplates.js
function createWorkbenchTemplates(ctx) {
  const { aspect, aspects, effectiveMode, prompt, resolution, resolutions, setAspect, setDrafts, setEditKind, setMode, setPrompt, setResolution, setStyle, setTemplateDraft, setTemplates, setWorkspace, showToast, style } = ctx;
  function applyTemplate(tpl) {
    if (!tpl) return;
    const rawMode = tpl.mode === "style" ? "style" : tpl.mode || "free";
    const legacySheet = rawMode === "sheet";
    const nextMode = rawMode === "style" ? "edit" : isSelectableMode(rawMode) && !legacySheet ? rawMode : "free";
    setDrafts(function(prev) {
      return Object.assign({}, prev, { [effectiveMode]: prompt });
    });
    setEditKind(rawMode === "style" ? "style" : "edit");
    setMode(nextMode);
    setPrompt(tpl.prompt || "");
    setStyle(tpl.style || "");
    if (tpl.aspect && aspects.indexOf(tpl.aspect) >= 0) setAspect(tpl.aspect);
    if (tpl.resolution && resolutions.indexOf(tpl.resolution) >= 0) setResolution(tpl.resolution);
    setWorkspace("create");
    showToast(
      legacySheet ? "\u65E7\u7248\u300C\u8BBE\u5B9A\u56FE / \u4E09\u89C6\u56FE\u300D\u6A21\u5F0F\u5DF2\u4E0B\u7EBF\uFF0C\u5DF2\u6309\u81EA\u7531\u521B\u4F5C\u5E94\u7528\u6A21\u677F\u300C" + (tpl.name || "\u672A\u547D\u540D\u6A21\u677F") + "\u300D" : "\u5DF2\u5E94\u7528\u6A21\u677F\u300C" + (tpl.name || "\u672A\u547D\u540D\u6A21\u677F") + "\u300D",
      "success"
    );
  }
  function openSaveTemplate() {
    if (!String(prompt || "").trim()) {
      showToast("\u5148\u586B\u5199\u63D0\u793A\u8BCD\u518D\u4FDD\u5B58\u6A21\u677F", "error");
      return;
    }
    setTemplateDraft({
      name: String(prompt || "").trim().slice(0, 30),
      mode: effectiveMode,
      prompt: String(prompt || "").trim(),
      style: style || "",
      aspect: aspect || "",
      resolution: resolution || ""
    });
  }
  async function saveTemplateDraft(draft) {
    try {
      const r = await apiPost("/templates", draft);
      if (r && Array.isArray(r.items)) setTemplates(r.items);
      else if (r && r.template) setTemplates(function(prev) {
        return [r.template].concat(prev);
      });
      showToast("\u63D0\u793A\u8BCD\u6A21\u677F\u5DF2\u4FDD\u5B58", "success");
    } catch (e) {
      showToast("\u4FDD\u5B58\u6A21\u677F\u5931\u8D25\uFF1A" + String(e && e.message || e), "error");
      throw e;
    }
  }
  async function toggleTemplateFavorite(tpl) {
    if (!tpl) return;
    try {
      const r = await apiPost("/templates/" + encodeURIComponent(tpl.id) + "/favorite", { favorite: !tpl.favorite });
      if (r && Array.isArray(r.items)) setTemplates(r.items);
      else setTemplates(function(prev) {
        return prev.map(function(x) {
          return x.id === tpl.id ? Object.assign({}, x, { favorite: !tpl.favorite }) : x;
        });
      });
      showToast(tpl.favorite ? "\u5DF2\u53D6\u6D88\u6536\u85CF\u6A21\u677F" : "\u5DF2\u6536\u85CF\u6A21\u677F", "success");
    } catch (e) {
      showToast("\u6536\u85CF\u6A21\u677F\u5931\u8D25\uFF1A" + String(e && e.message || e), "error");
    }
  }
  async function deleteTemplate(tpl) {
    if (!tpl) return;
    try {
      const r = await apiDelete("/templates/" + encodeURIComponent(tpl.id));
      if (r && Array.isArray(r.items)) setTemplates(r.items);
      else setTemplates(function(prev) {
        return prev.filter(function(x) {
          return x.id !== tpl.id;
        });
      });
      showToast("\u5DF2\u5220\u9664\u6A21\u677F\u300C" + (tpl.name || "\u672A\u547D\u540D\u6A21\u677F") + "\u300D", "success");
    } catch (e) {
      showToast("\u5220\u9664\u6A21\u677F\u5931\u8D25\uFF1A" + String(e && e.message || e), "error");
    }
  }
  return { applyTemplate, openSaveTemplate, saveTemplateDraft, toggleTemplateFavorite, deleteTemplate };
}

// src/client/workbench/WorkbenchProjects.js
function createWorkbenchProjects(ctx) {
  const { aspects, editKind, effectiveMode, projectId, resolutions, setActiveShotId, setAspect, setProjectId, setProjects, setPrompt, setRequirementEdits, setResolution, setStyle, setWorkspace, showToast, switchMode } = ctx;
  function selectProject(id) {
    setProjectId(id || "");
  }
  function handleProjectsChanged(items, focus) {
    const list = Array.isArray(items) ? items : [];
    setProjects(list);
    if (focus) setProjectId(focus.id);
    if (projectId && !list.some(function(p) {
      return p.id === projectId;
    })) setProjectId("");
  }
  function handleProjectDeleted(id) {
    if (projectId === id) setProjectId("");
    setActiveShotId("");
  }
  function applyProjectShot(project, shot) {
    if (!project || !shot) return;
    const legacySheet = shot.mode === "sheet";
    const targetMode = legacySheet ? "free" : shot.mode && isSelectableMode(shot.mode) ? shot.mode : "free";
    if (targetMode !== effectiveMode || targetMode === "edit" && editKind !== "edit") switchMode(targetMode);
    setPrompt(shot.prompt || shot.description || shot.title || "");
    const targetRequirement = legacySheet ? shot.requirement || (FALLBACK_MODES.sheet.requirement || "") : shot.requirement;
    if (targetRequirement !== void 0) {
      setRequirementEdits(function(prev) {
        return Object.assign({}, prev, { [targetMode]: targetRequirement || "" });
      });
    }
    if (shot.aspect && aspects.indexOf(shot.aspect) >= 0) setAspect(shot.aspect);
    if (shot.resolution && resolutions.indexOf(shot.resolution) >= 0) setResolution(shot.resolution);
    setStyle(shot.style || "");
    setProjectId(project.id);
    setActiveShotId(shot.id);
    setWorkspace("create");
    showToast(
      legacySheet ? "\u65E7\u7248\u8BBE\u5B9A\u56FE\u6A21\u5F0F\u5DF2\u4E0B\u7EBF\uFF0C\u5DF2\u6309\u81EA\u7531\u521B\u4F5C\u8F7D\u5165\u955C\u5934\u300C" + (shot.title || "\u672A\u547D\u540D\u955C\u5934") + "\u300D\u5E76\u4FDD\u7559\u539F\u63D0\u793A\u8BCD\u4E0E\u8981\u6C42\uFF1B\u89D2\u8272\u4E09\u89C6\u56FE\u8BF7\u5230\u89D2\u8272\u5E93\u751F\u6210\u8F6C\u9762\u677F" : "\u5DF2\u8F7D\u5165\u955C\u5934\u300C" + (shot.title || "\u672A\u547D\u540D\u955C\u5934") + "\u300D\uFF0C\u751F\u6210\u540E\u4F1A\u56DE\u586B\u5230\u5206\u955C",
      legacySheet ? "info" : "success"
    );
  }
  return { selectProject, handleProjectsChanged, handleProjectDeleted, applyProjectShot };
}

// src/client/workbench/WorkbenchReview.js
function createWorkbenchReview(ctx) {
  const { effectiveMode, projectId, prompt, refAnalyzeState, refreshHistory, refreshLibrary, setHistory, setHistoryView, setPrompt, setRefAnalyzeState, setRefBatchState, setReviewBatchState, setReviewState, setStyle, setTargetSlot, setWorkspace, showToast, switchMode } = ctx;
  function patchHistoryRecord(id, patch) {
    setHistoryView(function(prev) {
      return prev.map(function(x) {
        return x.id === id ? Object.assign({}, x, patch) : x;
      });
    });
    setHistory(function(prev) {
      return prev.map(function(x) {
        return x.id === id ? Object.assign({}, x, patch) : x;
      });
    });
  }
  async function runImageReview(record, force) {
    if (!record) return;
    if (!force && record.review) {
      setReviewState({ record, busy: false, result: record.review, error: "" });
      return;
    }
    setReviewState({ record, busy: true, result: record.review || null, error: "" });
    try {
      const roleGroups = roleUsageOfRecord(record);
      const main = roleGroups.find(function(g) {
        return g.main;
      }) || roleGroups[0];
      const r = await apiPost("/history/" + encodeURIComponent(record.id) + "/review", {
        roleId: main && main.roleId ? main.roleId : "",
        projectId: projectId || ""
      });
      const review = r && r.review;
      if (review) patchHistoryRecord(record.id, { review });
      setReviewState({ record: Object.assign({}, record, review ? { review } : {}), busy: false, result: review, error: "" });
      showToast("AI \u8BC4\u56FE\u5B8C\u6210", "success");
    } catch (e) {
      setReviewState(function(prev) {
        return prev ? Object.assign({}, prev, { busy: false, error: String(e && e.message || e) }) : prev;
      });
    }
  }
  function openImageReview(record) {
    if (!record) return;
    if (record.review) {
      setReviewState({ record, busy: false, result: record.review, error: "" });
      return;
    }
    runImageReview(record, true);
  }
  async function runBatchReview(records, force) {
    const ids = (Array.isArray(records) ? records : []).filter(function(r) {
      return r && r.status === "done" && r.id;
    }).map(function(r) {
      return r.id;
    });
    if (!ids.length) {
      showToast("\u5F53\u524D\u5217\u8868\u6CA1\u6709\u53EF\u8BC4\u56FE\u7684\u5B8C\u6210\u7ED3\u679C", "info");
      return;
    }
    if (setReviewBatchState) setReviewBatchState({ busy: true, jobId: "", total: ids.length, job: null, result: null, error: "" });
    try {
      const started = await apiPost("/history/review/batch", {
        historyIds: ids,
        projectId: projectId || "",
        force: force === true
      });
      const jobId = started && started.jobId;
      if (!jobId) throw new Error("\u6279\u91CF\u8BC4\u56FE\u6CA1\u6709\u8FD4\u56DE\u4EFB\u52A1 id");
      if (setReviewBatchState) setReviewBatchState({ busy: true, jobId, total: ids.length, job: null, result: null, error: "" });
      let job = null;
      for (let i = 0; i < 600; i++) {
        await new Promise(function(resolve) {
          setTimeout(resolve, 700);
        });
        job = await apiGet("/job?id=" + encodeURIComponent(jobId));
        if (!job || job.status !== "running") break;
        if (setReviewBatchState) setReviewBatchState({ busy: true, jobId, total: ids.length, job, result: null, error: "" });
      }
      if (!job || job.status === "running") throw new Error("\u6279\u91CF\u8BC4\u56FE\u8D85\u65F6\uFF0C\u53EF\u5728\u4EFB\u52A1\u4E2D\u5FC3\u67E5\u770B");
      const result = job.result || null;
      if (refreshHistory) await refreshHistory();
      if (setReviewBatchState) setReviewBatchState({ busy: false, jobId, total: ids.length, job, result, error: job.status === "failed" ? job.error || "\u6279\u91CF\u8BC4\u56FE\u5931\u8D25" : "" });
      if (job.status === "done") {
        const summary = result ? "\u6279\u91CF\u8BC4\u56FE\u5B8C\u6210\uFF1A\u65B0\u8BC4 " + (result.reviewed || 0) + " \u5F20" + (result.alreadyReviewed ? "\uFF0C\u8DF3\u8FC7\u5DF2\u6709 " + result.alreadyReviewed + " \u5F20" : "") + (result.failed ? "\uFF0C\u5931\u8D25 " + result.failed + " \u5F20" : "") + (result.averageOverall != null ? "\uFF0C\u5E73\u5747 " + result.averageOverall + " \u5206" : "") : "\u6279\u91CF\u8BC4\u56FE\u5B8C\u6210";
        showToast(summary, result && result.failed ? "info" : "success");
      } else {
        showToast(job.error || "\u6279\u91CF\u8BC4\u56FE\u5931\u8D25", "error");
      }
    } catch (e) {
      const message = String(e && e.message || e);
      if (setReviewBatchState) setReviewBatchState(function(prev) {
        return Object.assign({}, prev || { total: ids.length }, { busy: false, error: message });
      });
      showToast("\u6279\u91CF\u8BC4\u56FE\u5931\u8D25\uFF1A" + message, "error");
    }
  }
  function applyReviewPrompt(text) {
    const next = String(text || "").trim();
    if (!next) return;
    setPrompt(next);
    setReviewState(null);
    setWorkspace("create");
    showToast("\u5DF2\u628A AI \u5EFA\u8BAE\u63D0\u793A\u8BCD\u586B\u5165\u5DE5\u4F5C\u53F0\uFF0C\u53EF\u7EE7\u7EED\u7F16\u8F91\u540E\u751F\u6210", "success");
  }
  function sourceOfRef(ref) {
    const r = ref || {};
    if (r.type === "upload" || r.tmpId) return { tmpId: r.tmpId, name: r.name || r.label || "\u53C2\u8003\u56FE" };
    if (r.type === "library") return { category: r.category, id: r.id, file: r.file || "", name: r.name || r.label || "\u53C2\u8003\u56FE" };
    if (r.type === "history") return { historyId: r.historyId, index: r.index || 0, name: r.name || r.label || "\u751F\u6210\u7ED3\u679C" };
    if (r.type === "role") return { roleId: r.roleId, refId: r.refId, name: r.name || r.label || "\u89D2\u8272\u53C2\u8003" };
    if (r.dataUrl) return { dataUrl: r.dataUrl, name: r.name || r.label || "\u53C2\u8003\u56FE" };
    return null;
  }
  async function runReferenceAnalyze(ref, force) {
    if (!ref) return;
    const source = sourceOfRef(ref);
    if (!source) {
      showToast("\u8FD9\u4E2A\u53C2\u8003\u56FE\u6765\u6E90\u6682\u4E0D\u652F\u6301 AI \u7406\u89E3", "error");
      return;
    }
    setRefAnalyzeState(function(prev) {
      const keep = prev && prev.ref === ref;
      return { ref, busy: true, result: keep ? prev.result : null, error: "", saving: false };
    });
    try {
      const r = await apiPost("/reference/analyze", {
        source,
        prompt,
        mode: effectiveMode,
        projectId: projectId || "",
        name: ref.name || ref.label || "",
        force: force === true
      });
      setRefAnalyzeState(function(prev) {
        if (!prev || prev.ref !== ref) return prev;
        return Object.assign({}, prev, { busy: false, result: r.analysis, cached: r.cached === true, error: "" });
      });
      if (r && r.cached === true) showToast("\u5DF2\u8BFB\u53D6\u53C2\u8003\u56FE\u5206\u6790\u7F13\u5B58", "info");
    } catch (e) {
      setRefAnalyzeState(function(prev) {
        if (!prev || prev.ref !== ref) return prev;
        return Object.assign({}, prev, { busy: false, error: String(e && e.message || e) });
      });
    }
  }
  async function runBatchReferenceAnalyze(refs) {
    const list = (Array.isArray(refs) ? refs : []).map(function(ref) {
      return { ref, source: sourceOfRef(ref) };
    }).filter(function(x) {
      return !!x.source;
    });
    if (!list.length) {
      showToast("\u6CA1\u6709\u53EF\u6279\u91CF\u7406\u89E3\u7684\u53C2\u8003\u56FE", "info");
      return;
    }
    if (setRefBatchState) setRefBatchState({ busy: true, refs, result: null, error: "" });
    try {
      const r = await apiPost("/reference/analyze/batch", {
        items: list.slice(0, 8).map(function(x) {
          return { source: x.source, name: x.ref.name || x.ref.label || "" };
        }),
        prompt,
        mode: effectiveMode,
        projectId: projectId || ""
      });
      if (setRefBatchState) setRefBatchState({ busy: false, refs, result: r, error: "" });
    } catch (e) {
      if (setRefBatchState) setRefBatchState({ busy: false, refs, result: null, error: String(e && e.message || e) });
    }
  }
  function applyRefAnalysisPrompt(analysis) {
    if (!analysis || !analysis.suggestedPrompt) return;
    setPrompt(analysis.suggestedPrompt);
    setRefAnalyzeState(null);
    setWorkspace("create");
    showToast("\u5DF2\u5C06\u53C2\u8003\u56FE\u5206\u6790\u7ED3\u679C\u586B\u5165\u63D0\u793A\u8BCD", "success");
  }
  function applyRefAnalysisSettings(analysis) {
    if (!analysis) return;
    const legacySheet = analysis.suggestedMode === "sheet";
    if (analysis.suggestedMode && !legacySheet && isSelectableMode(analysis.suggestedMode)) switchMode(analysis.suggestedMode);
    if (analysis.suggestedStyle) setStyle(analysis.suggestedStyle);
    if (analysis.suggestedSlot && SLOT_ORDER.indexOf(analysis.suggestedSlot) >= 0) setTargetSlot(analysis.suggestedSlot);
    setRefAnalyzeState(null);
    showToast(
      legacySheet ? "\u65E7\u7248\u8BBE\u5B9A\u56FE\u6A21\u5F0F\u5DF2\u4E0B\u7EBF\uFF0C\u5DF2\u5E94\u7528\u753B\u98CE / \u69FD\u4F4D\u5EFA\u8BAE\uFF1B\u89D2\u8272\u4E09\u89C6\u56FE\u8BF7\u5230\u89D2\u8272\u5E93\u751F\u6210\u8F6C\u9762\u677F" : "\u5DF2\u5E94\u7528\u53C2\u8003\u56FE\u5EFA\u8BAE\u7684\u6A21\u5F0F / \u753B\u98CE / \u69FD\u4F4D",
      "success"
    );
  }
  async function saveRefAnalysisAsset(saveAs) {
    const stateNow = refAnalyzeState;
    if (!stateNow || !stateNow.ref || !saveAs) return;
    const source = sourceOfRef(stateNow.ref);
    if (!source) return;
    setRefAnalyzeState(function(prev) {
      return prev ? Object.assign({}, prev, { saving: true }) : prev;
    });
    try {
      const r = await apiPost("/reference/save-asset", {
        source,
        category: saveAs.category,
        name: saveAs.name,
        description: saveAs.description,
        tags: stateNow.result && stateNow.result.tags
      });
      setRefAnalyzeState(function(prev) {
        return prev ? Object.assign({}, prev, { saving: false }) : prev;
      });
      refreshLibrary();
      showToast("\u5DF2\u4FDD\u5B58\u5230\u7D20\u6750\u5E93\uFF1A" + (r && r.entry && r.entry.name || saveAs.name || ""), "success");
    } catch (e) {
      setRefAnalyzeState(function(prev) {
        return prev ? Object.assign({}, prev, { saving: false, error: String(e && e.message || e) }) : prev;
      });
      showToast("\u4FDD\u5B58\u7D20\u6750\u5931\u8D25\uFF1A" + String(e && e.message || e), "error");
    }
  }
  return { patchHistoryRecord, runImageReview, openImageReview, runBatchReview, applyReviewPrompt, sourceOfRef, runReferenceAnalyze, runBatchReferenceAnalyze, applyRefAnalysisPrompt, applyRefAnalysisSettings, saveRefAnalysisAsset };
}

// src/client/workbench/AgentDraftRefs.js
function existingRefsByUid(slots) {
  const map = {};
  SLOT_ORDER.forEach(function(slot) {
    (slots && slots[slot] || []).forEach(function(ref) {
      if (ref && ref.uid) map[ref.uid] = ref;
    });
  });
  return map;
}
function tempRefPath(tmpId) {
  return API + "/file?tmp=" + encodeURIComponent(String(tmpId || ""));
}
function buildSlotItem(c, slot, existingByUid, roles) {
  const src = c && typeof c === "object" ? c : {};
  const uid = src.uid || (src.type === "role" ? "role:" + src.roleId + ":" + src.refId : src.type === "library" ? "library:" + src.category + ":" + src.id : src.type === "history" ? "history:" + src.historyId + ":" + (Number(src.index) || 0) : src.type === "upload" ? "upload:" + src.tmpId : "ref:" + (src.type || "extra") + ":" + (src.name || src.label || "unnamed"));
  const existing = existingByUid[uid] || null;
  const type = src.type || (src.roleId ? "role" : src.historyId ? "history" : src.category && src.id ? "library" : src.tmpId ? "upload" : "extra");
  const desc = src.description || existing && existing.description || "";
  let item = null;
  if (type === "role") {
    const roleId = src.roleId || "";
    const refId = src.refId || "";
    if (!roleId || !refId) return existing ? Object.assign({}, existing, { role: slot }) : null;
    const role = (roles || []).find(function(r) {
      return r && r.id === roleId;
    });
    const ref = role && Array.isArray(role.refs) ? role.refs.find(function(r) {
      return r && r.id === refId;
    }) : null;
    if (!existing && role && ref) {
      item = roleRefToSlotItem(role, ref, slot);
    } else if (!existing) {
      item = {
        uid,
        type: "role",
        roleId,
        refId,
        name: role && role.name || src.roleName || src.name || "\u89D2\u8272",
        roleName: src.roleName || role && role.name || src.name || "",
        label: src.label || src.refRole || src.name || "\u89D2\u8272\u53C2\u8003",
        refRole: src.refRole || "",
        primary: src.primary === true,
        description: desc,
        path: roleRefPath(roleId, refId),
        role: slot
      };
    } else {
      item = Object.assign({}, existing);
    }
    item.roleId = roleId;
    item.refId = refId;
    item.role = slot;
    item.name = item.name || src.name || src.roleName || "";
    item.roleName = item.roleName || src.roleName || item.name || "";
    item.label = item.label || src.label || "";
    item.refRole = item.refRole || src.refRole || "";
    item.primary = typeof item.primary === "boolean" ? item.primary : src.primary === true;
    if (desc) item.description = desc;
    if (typeof src.roleMain === "boolean") item.roleMain = src.roleMain;
  } else if (type === "library") {
    const file = src.file || existing && existing.file || "";
    item = Object.assign({}, existing || {}, {
      uid,
      type: "library",
      role: slot,
      category: src.category || "",
      id: src.id || "",
      file,
      name: src.name || src.label || existing && existing.name || "\u7D20\u6750",
      label: src.label || src.name || existing && existing.label || "\u7D20\u6750",
      description: desc,
      path: src.path || existing && existing.path || libraryFilePath({ category: src.category, id: src.id, cover: file }, file)
    });
  } else if (type === "history") {
    const index = Number(src.index) || 0;
    item = Object.assign({}, existing || {}, {
      uid,
      type: "history",
      role: slot,
      historyId: src.historyId || "",
      index,
      name: src.name || src.label || existing && existing.name || "\u751F\u6210\u7ED3\u679C",
      label: src.label || src.name || existing && existing.label || "\u751F\u6210\u7ED3\u679C",
      description: desc,
      path: src.path || existing && existing.path || historyImagePath(src.historyId, index)
    });
  } else if (type === "upload") {
    item = Object.assign({}, existing || {}, {
      uid,
      type: "upload",
      role: slot,
      tmpId: src.tmpId || "",
      name: src.name || src.label || existing && existing.name || "\u4E0A\u4F20\u56FE\u7247",
      label: src.label || src.name || existing && existing.label || "\u4E0A\u4F20\u56FE\u7247",
      description: desc,
      path: src.path || existing && existing.path || tempRefPath(src.tmpId)
    });
  } else {
    if (!existing && !src.path && !src.name && !src.label) return null;
    item = Object.assign({}, existing || {}, {
      uid,
      type,
      role: slot,
      name: src.name || existing && existing.name || src.label || "\u53C2\u8003\u56FE",
      label: src.label || existing && existing.label || src.name || "\u53C2\u8003\u56FE",
      description: desc,
      path: src.path || existing && existing.path || ""
    });
  }
  if (typeof src.roleMain === "boolean" && type === "role") item.roleMain = src.roleMain;
  return item;
}
function normalizeMainRole(slots) {
  const roleItems = [];
  SLOT_ORDER.forEach(function(s) {
    (slots[s] || []).forEach(function(r) {
      if (r && r.type === "role" && r.roleId) roleItems.push(r);
    });
  });
  if (!roleItems.length || roleItems.some(function(r) {
    return r.roleMain === true;
  })) return;
  const mainId = roleItems[0].roleId;
  roleItems.forEach(function(r) {
    r.roleMain = r.roleId === mainId;
  });
}
function slotsFromContextRefs(refs, opts) {
  const options = opts || {};
  const allowed = options.modeDef && options.modeDef.slots || SLOT_ORDER;
  const maxRefs = Math.max(1, Number(options.maxRefs) || 10);
  const existingByUid = existingRefsByUid(options.currentSlots);
  const next = {};
  SLOT_ORDER.forEach(function(s) {
    next[s] = [];
  });
  let count = 0;
  for (const raw of Array.isArray(refs) ? refs : []) {
    if (!raw || count >= maxRefs) continue;
    let slot = raw.role || "extra";
    if (allowed.indexOf(slot) < 0) slot = allowed.indexOf("extra") >= 0 ? "extra" : allowed[0];
    if (!slot) continue;
    const item = buildSlotItem(raw, slot, existingByUid, options.roles);
    if (!item) continue;
    next[slot].push(item);
    count++;
  }
  normalizeMainRole(next);
  return next;
}
function draftChangeTouchesRefs(change) {
  if (!change || typeof change !== "object") return false;
  if (change.kind !== "undo" && change.kind !== "agent") return false;
  const refs = change.refs || {};
  if (Array.isArray(refs.added) && refs.added.length) return true;
  if (Array.isArray(refs.removed) && refs.removed.length) return true;
  if (Array.isArray(refs.moved) && refs.moved.length) return true;
  return false;
}
function draftChangeTouchesRoles(change) {
  if (!change || typeof change !== "object") return false;
  if (!Array.isArray(change.fields)) return false;
  return change.fields.some(function(f) {
    return f && f.field === "selectedRoleIds";
  });
}

// src/client/workbench/WorkbenchRoleSlots.js
function createWorkbenchRoleSlots(ctx) {
  const { activeSessionId, aspects, drafts, editKind, effectiveMode, findModeDef: findModeDef2, maxRefs, mode, modeDef, modes, prompt, resolutions, rolePlansRef, roles, setAspect, setCount, setDraftChange, setDrafts, setEditKind, setMode, setProjectId, setPrompt, setRequirementEdits, setResolution, setSlots, setStyle, setTargetSlot, setTransparent, showToast, slots, slotsRef, targetSlot } = ctx;
  function restoreRolePlan(modeId, opts) {
    const o = opts || {};
    const targetMode = modeId || effectiveMode;
    const saved = rolePlansRef.current && rolePlansRef.current[targetMode];
    if (!saved || !saved.length) {
      if (!o.silent) showToast("\u5F53\u524D\u6A21\u5F0F\u6CA1\u6709\u4FDD\u5B58\u7684\u89D2\u8272\u53C2\u8003\u65B9\u6848", "info");
      return null;
    }
    const prevSlots = slotsRef.current || slots;
    const def = targetMode === effectiveMode ? modeDef : findModeDef2(modes, targetMode);
    const next = applyRolePlanToSlots(prevSlots, saved, roles, def, maxRefs);
    const wanted = saved.reduce(function(n, entry) {
      return n + (Array.isArray(entry.refIds) ? entry.refIds.length : 0);
    }, 0);
    const applied = SLOT_ORDER.reduce(function(n, s) {
      return n + (next[s] || []).filter(function(x) {
        return x && x.type === "role";
      }).length;
    }, 0);
    slotsRef.current = next;
    setSlots(next);
    saveRolePlanForMode(targetMode, next);
    const list = def.slots || [];
    const reqs = def.required || [];
    const missing = reqs.find(function(s) {
      return !(next[s] && next[s].length);
    });
    setTargetSlot(missing || (def.requiredAny || [])[0] || list[0] || "extra");
    if (!o.silent) {
      if (applied > 0) {
        showToast("\u5DF2\u6062\u590D\u4E0A\u6B21\u89D2\u8272\u53C2\u8003\u65B9\u6848\uFF08" + applied + " \u5F20" + (applied < wanted ? "\uFF0C\u5DF2\u8DF3\u8FC7\u5931\u6548\u89D2\u8272 / \u53C2\u8003\u56FE" : "") + "\uFF09", "success");
      } else {
        showToast("\u4E0A\u6B21\u89D2\u8272\u53C2\u8003\u65B9\u6848\u91CC\u7684\u89D2\u8272\u6216\u53C2\u8003\u56FE\u5DF2\u5931\u6548", "info");
      }
    }
    return next;
  }
  function saveRolePlanForMode(modeId, nextSlots) {
    const plans = Object.assign({}, rolePlansRef.current || {});
    const plan = captureRolePlanFromSlots(nextSlots);
    if (plan.length) plans[modeId] = plan;
    else delete plans[modeId];
    rolePlansRef.current = plans;
    writeStoredRolePlans(activeSessionId, plans);
  }
  function commitRoleSlots(updater, modeId) {
    const prev = slotsRef.current || slots;
    const next = updater(prev);
    if (!next || next === prev) return prev;
    slotsRef.current = next;
    setSlots(next);
    saveRolePlanForMode(modeId || effectiveMode, next);
    return next;
  }
  function applySelectedRoleIds(ids, modeId) {
    if (!roles || !roles.length) return;
    const targetMode = modeId || effectiveMode;
    const prev = slotsRef.current || slots;
    let next = {};
    SLOT_ORDER.forEach(function(s) {
      next[s] = (prev[s] || []).filter(function(x) {
        return !x || x.type !== "role";
      });
    });
    const wanted = Array.isArray(ids) ? ids : [];
    for (let i = 0; i < wanted.length; i++) {
      const role = roles.find(function(r) {
        return r.id === wanted[i];
      });
      if (!role) continue;
      const available = Math.max(0, maxRefs - countRefsInSlots(next));
      if (available <= 0) break;
      let picks = smartRoleRefsClient(role, targetMode);
      if (!picks.length) continue;
      picks = picks.slice(0, available);
      const slot = roleSlotOf(role.id, next);
      const items = picks.map(function(ref) {
        return roleRefToSlotItem(role, ref, slot);
      });
      next = normalizeRoleMainInSlots(insertRoleItemsInSlots(next, role.id, slot, items));
    }
    commitRoleSlots(function() {
      return next;
    }, targetMode);
  }
  function applyAgentDraft(ctx2, opts) {
    if (!ctx2 || typeof ctx2 !== "object") return;
    const o = opts || {};
    const change = ctx2.draftChange && typeof ctx2.draftChange === "object" ? ctx2.draftChange : null;
    const rawCtxMode = typeof ctx2.mode === "string" ? ctx2.mode : "";
    const legacySheet = rawCtxMode === "sheet";
    const nextMode = legacySheet ? "free" : rawCtxMode && isSelectableMode(rawCtxMode) ? rawCtxMode : effectiveMode;
    if (nextMode !== effectiveMode || legacySheet) {
      setDrafts(function(prev) {
        return Object.assign({}, prev, { [effectiveMode]: prompt });
      });
      setEditKind("edit");
      setMode(nextMode);
    }
    if (typeof ctx2.prompt === "string") setPrompt(ctx2.prompt);
    if (typeof ctx2.requirement === "string") {
      const nextReq = ctx2.requirement || (legacySheet ? FALLBACK_MODES.sheet.requirement || "" : "");
      setRequirementEdits(function(prev) {
        return Object.assign({}, prev, { [nextMode]: nextReq });
      });
    }
    if (typeof ctx2.style === "string") setStyle(ctx2.style);
    if (ctx2.aspect && aspects.indexOf(ctx2.aspect) >= 0) setAspect(ctx2.aspect);
    if (ctx2.resolution && resolutions.indexOf(ctx2.resolution) >= 0) setResolution(ctx2.resolution);
    if (Number(ctx2.count) > 0) setCount(Math.max(1, Math.min(4, Number(ctx2.count))));
    if (typeof ctx2.transparent === "boolean") setTransparent(ctx2.transparent);
    if (typeof ctx2.projectId === "string") setProjectId(ctx2.projectId);
    const refsChanged = draftChangeTouchesRefs(change);
    if (refsChanged && Array.isArray(ctx2.refs)) {
      const def = findModeDef2(modes, nextMode);
      const prevSlots = slotsRef.current || slots;
      const nextSlots = slotsFromContextRefs(ctx2.refs, {
        roles,
        currentSlots: prevSlots,
        modeDef: def,
        maxRefs
      });
      slotsRef.current = nextSlots;
      setSlots(nextSlots);
      saveRolePlanForMode(nextMode, nextSlots);
    }
    const rolesChanged = draftChangeTouchesRoles(change);
    if (Array.isArray(ctx2.selectedRoleIds) && !refsChanged) {
      const currentSlots = slotsRef.current || slots;
      const hasRole = SLOT_ORDER.some(function(s) {
        return (currentSlots[s] || []).some(function(x) {
          return x && x.type === "role";
        });
      });
      if (rolesChanged || !hasRole) applySelectedRoleIds(ctx2.selectedRoleIds, nextMode);
    }
    if (change && typeof setDraftChange === "function") setDraftChange(change);
    if (!o.silent) {
      const summary = change && change.summary ? change.summary : "\u8349\u7A3F\u5DF2\u66F4\u65B0";
      const conflictCount = change && Array.isArray(change.conflicts) ? change.conflicts.length : 0;
      const legacyNote = legacySheet ? "\uFF1B\u65E7\u7248\u8BBE\u5B9A\u56FE\u6A21\u5F0F\u5DF2\u4E0B\u7EBF\uFF0C\u5DF2\u5207\u6362\u4E3A\u81EA\u7531\u521B\u4F5C\u5E76\u4FDD\u7559\u539F\u63D0\u793A\u8BCD" : "";
      showToast("DSH Agent \u5DF2\u66F4\u65B0\u5DE5\u4F5C\u53F0\u8349\u7A3F\uFF1A" + summary + (conflictCount ? "\uFF08" + conflictCount + " \u6761\u51B2\u7A81\u63D0\u793A\uFF09" : "") + legacyNote, conflictCount ? "info" : "info");
    }
  }
  function prepareRoleSlotsForMode(modeId, def, prevSlots) {
    if (!roles || !roles.length) return prevSlots;
    const currentPlan = captureRolePlanFromSlots(prevSlots);
    const saved = rolePlansRef.current && rolePlansRef.current[modeId];
    let plan = Array.isArray(saved) && saved.length ? saved : null;
    if (!plan) {
      if (!currentPlan.length) return prevSlots;
      plan = buildSmartRolePlanFromSlots(prevSlots, roles, modeId);
    }
    if (!plan || !plan.length) return prevSlots;
    let next = applyRolePlanToSlots(prevSlots, plan, roles, def, maxRefs);
    const hasRole = SLOT_ORDER.some(function(s) {
      return (next[s] || []).some(function(x) {
        return x && x.type === "role";
      });
    });
    if (!hasRole && currentPlan.length) {
      const fallback = buildSmartRolePlanFromSlots(prevSlots, roles, modeId);
      if (fallback.length) next = applyRolePlanToSlots(prevSlots, fallback, roles, def, maxRefs);
    }
    return next;
  }
  function switchMode(nextId) {
    if (nextId === mode) {
      if (nextId === "edit" && editKind !== "edit") {
        const prevSlots2 = slotsRef.current || slots;
        saveRolePlanForMode(effectiveMode, prevSlots2);
        const editDef = findModeDef2(modes, "edit");
        const nextSlots2 = prepareRoleSlotsForMode("edit", editDef, prevSlots2);
        setDrafts(function(prev) {
          return Object.assign({}, prev, { [effectiveMode]: prompt });
        });
        setEditKind("edit");
        setPrompt(drafts.edit !== void 0 ? drafts.edit : editDef.prompt || "");
        setStyle("");
        if (nextSlots2 !== prevSlots2) {
          slotsRef.current = nextSlots2;
          setSlots(nextSlots2);
          saveRolePlanForMode("edit", nextSlots2);
        }
        const list2 = editDef.slots || [];
        const reqs2 = editDef.required || [];
        const missing2 = reqs2.find(function(s) {
          return !(nextSlots2[s] && nextSlots2[s].length);
        });
        setTargetSlot(missing2 || (editDef.requiredAny || [])[0] || list2[0] || "extra");
      }
      return;
    }
    const prevSlots = slotsRef.current || slots;
    saveRolePlanForMode(effectiveMode, prevSlots);
    setDrafts(function(prev) {
      return Object.assign({}, prev, { [effectiveMode]: prompt });
    });
    const def = findModeDef2(modes, nextId);
    const nextSlots = prepareRoleSlotsForMode(nextId, def, prevSlots);
    if (nextSlots !== prevSlots) {
      slotsRef.current = nextSlots;
      setSlots(nextSlots);
      saveRolePlanForMode(nextId, nextSlots);
    }
    setEditKind("edit");
    setMode(nextId);
    setPrompt(drafts[nextId] !== void 0 ? drafts[nextId] : def.prompt || "");
    setStyle("");
    const list = def.slots || [];
    const reqs = def.required || [];
    const missing = reqs.find(function(s) {
      return !(nextSlots[s] && nextSlots[s].length);
    });
    setTargetSlot(missing || (def.requiredAny || [])[0] || list[0] || "extra");
  }
  function switchEditKind(nextKind) {
    if (nextKind === editKind) return;
    const prevSlots = slotsRef.current || slots;
    saveRolePlanForMode(effectiveMode, prevSlots);
    const nextMode = nextKind === "style" ? "style" : "edit";
    const nextDef = findModeDef2(modes, nextMode);
    const nextSlots = prepareRoleSlotsForMode(nextMode, nextDef, prevSlots);
    if (nextSlots !== prevSlots) {
      slotsRef.current = nextSlots;
      setSlots(nextSlots);
      saveRolePlanForMode(nextMode, nextSlots);
    }
    setDrafts(function(prev) {
      return Object.assign({}, prev, { [effectiveMode]: prompt });
    });
    setEditKind(nextKind);
    setPrompt(drafts[nextMode] !== void 0 ? drafts[nextMode] : nextDef.prompt || "");
    setStyle("");
  }
  function addRef(slot, ref) {
    const def = modeDef;
    const list = def.slots || [];
    const safeSlot = list.indexOf(slot) >= 0 ? slot : list[0] || "extra";
    function advanceToMissingRequired(nextSlots) {
      const reqs = def.required || [];
      for (let i = 0; i < reqs.length; i++) {
        if (!(nextSlots[reqs[i]] && nextSlots[reqs[i]].length)) {
          const nextTarget = reqs[i];
          setTimeout(function() {
            setTargetSlot(nextTarget);
          }, 0);
          break;
        }
      }
      return nextSlots;
    }
    setSlots(function(prev) {
      if (safeSlot === "base") {
        const next = Object.assign({}, prev);
        const old = (prev.base || [])[0];
        if (old && old.type === "role" && ref.type !== "role" && list.indexOf("character") >= 0) {
          next.character = [Object.assign({}, old, { role: "character" })];
        }
        next.base = [Object.assign({}, ref, { role: "base" })];
        return advanceToMissingRequired(next);
      }
      const current = prev[safeSlot] || [];
      const existing = current.findIndex(function(x) {
        return x.uid === ref.uid;
      });
      if (existing >= 0) {
        const next = current.slice();
        next.splice(existing, 1);
        return Object.assign({}, prev, { [safeSlot]: next });
      }
      const total = activeRefsOf(prev, def).length;
      if (total >= maxRefs) {
        setTimeout(function() {
          showToast("\u53C2\u8003\u56FE\u6700\u591A " + maxRefs + " \u5F20", "error");
        }, 0);
        return prev;
      }
      return advanceToMissingRequired(Object.assign({}, prev, { [safeSlot]: current.concat([Object.assign({}, ref, { role: safeSlot })]) }));
    });
  }
  function removeRef(slot, uid) {
    setSlots(function(prev) {
      const current = prev[slot] || [];
      return Object.assign({}, prev, { [slot]: current.filter(function(x) {
        return x.uid !== uid;
      }) });
    });
  }
  function roleRefsForSlots(role, slot, modeId) {
    if (!role) return [];
    const picks = smartRoleRefsClient(role, modeId || effectiveMode);
    return picks.slice(0, Math.max(1, maxRefs || 10)).map(function(ref) {
      return roleRefToSlotItem(role, ref, slot);
    });
  }
  function roleSlotOf(roleId, slotMap) {
    const map = slotMap || slotsRef.current || slots;
    const list = modeDef.slots || [];
    for (let i = 0; i < SLOT_ORDER.length; i++) {
      const slot = SLOT_ORDER[i];
      if (list.indexOf(slot) < 0) continue;
      if ((map[slot] || []).some(function(r) {
        return r && r.type === "role" && r.roleId === roleId;
      })) return slot;
    }
    if (list.indexOf("character") >= 0) return "character";
    return targetSlot && list.indexOf(targetSlot) >= 0 ? targetSlot : list[0] || "extra";
  }
  function roleAssociated(slotMap, roleId) {
    return SLOT_ORDER.some(function(s) {
      return (slotMap[s] || []).some(function(x) {
        return x && x.type === "role" && x.roleId === roleId;
      });
    });
  }
  function countRefsInSlots(slotMap) {
    return SLOT_ORDER.reduce(function(n, s) {
      return n + (slotMap[s] || []).length;
    }, 0);
  }
  function toggleRoleRef(roleId, ref) {
    const role = (roles || []).find(function(r) {
      return r.id === roleId;
    });
    if (!role || !ref || !ref.id) return;
    const prev = slotsRef.current || slots;
    const exists = SLOT_ORDER.some(function(s) {
      return (prev[s] || []).some(function(x) {
        return x && x.type === "role" && x.roleId === roleId && x.refId === ref.id;
      });
    });
    if (exists) {
      const next2 = normalizeRoleMainInSlots(removeRoleItemsFromSlots(prev, roleId, ref.id));
      const still = roleAssociated(next2, roleId);
      commitRoleSlots(function() {
        return next2;
      });
      if (!still) showToast("\u5DF2\u53D6\u6D88\u89D2\u8272\u300C" + role.name + "\u300D\u7684\u5173\u8054\uFF08\u89D2\u8272\u8D44\u4EA7\u4ECD\u4FDD\u7559\uFF09", "info");
      return;
    }
    if (countRefsInSlots(prev) >= maxRefs) {
      showToast("\u53C2\u8003\u56FE\u6700\u591A " + maxRefs + " \u5F20\uFF0C\u8BF7\u5148\u79FB\u9664\u5176\u4ED6\u53C2\u8003\u6216\u5173\u95ED\u90E8\u5206\u52FE\u9009", "error");
      return;
    }
    const slot = roleSlotOf(roleId, prev);
    const item = roleRefToSlotItem(role, ref, slot);
    const next = normalizeRoleMainInSlots(appendRoleItemToSlots(prev, roleId, slot, item));
    commitRoleSlots(function() {
      return next;
    });
  }
  function applyRoleSelection(roleId, selection) {
    const role = (roles || []).find(function(r) {
      return r.id === roleId;
    });
    if (!role) return;
    const prev = slotsRef.current || slots;
    const slot = roleSlotOf(roleId, prev);
    const all = sortedRoleRefsClient(role);
    if (!all.length) return;
    let chosen = selection === "all" ? all.slice() : smartRoleRefsClient(role, modeDef.id || effectiveMode);
    const currentRoleTotal = SLOT_ORDER.reduce(function(n, s) {
      return n + (prev[s] || []).filter(function(x) {
        return x && x.type === "role" && x.roleId === roleId;
      }).length;
    }, 0);
    const total = countRefsInSlots(prev);
    const available = Math.max(0, maxRefs - (total - currentRoleTotal));
    if (available <= 0) {
      showToast("\u5F53\u524D\u53C2\u8003\u56FE\u5DF2\u5360\u6EE1 " + maxRefs + " \u5F20\uFF0C\u8BF7\u5148\u79FB\u9664\u5176\u4ED6\u53C2\u8003", "error");
      return;
    }
    let truncated = false;
    if (chosen.length > available) {
      chosen = chosen.slice(0, available);
      truncated = true;
    }
    if (!chosen.length) return;
    const items = chosen.map(function(ref) {
      return roleRefToSlotItem(role, ref, slot);
    });
    const next = normalizeRoleMainInSlots(insertRoleItemsInSlots(prev, roleId, slot, items));
    commitRoleSlots(function() {
      return next;
    });
    if (selection === "smart") showToast("\u5DF2\u91CD\u7F6E\u4E3A\u667A\u80FD\u63A8\u8350\uFF1A\u542F\u7528 " + items.length + " / " + all.length + " \u5F20\u89D2\u8272\u53C2\u8003", "success");
    else showToast((truncated ? "\u53D7\u53C2\u8003\u56FE\u4E0A\u9650\u9650\u5236\uFF0C" : "") + "\u5DF2\u542F\u7528 " + items.length + " / " + all.length + " \u5F20\u89D2\u8272\u53C2\u8003", "success");
  }
  function setPrimaryRole(roleId) {
    const role = (roles || []).find(function(r) {
      return r.id === roleId;
    });
    const prev = slotsRef.current || slots;
    if (!role || !roleAssociated(prev, roleId)) return;
    const next = promoteRoleInSlots(prev, roleId, roleSlotOf(roleId, prev));
    commitRoleSlots(function() {
      return next;
    });
    showToast("\u5DF2\u628A\u89D2\u8272\u300C" + role.name + "\u300D\u8BBE\u4E3A\u4E3B\u89D2", "success");
  }
  function removeRole(roleId) {
    const role = (roles || []).find(function(r) {
      return r.id === roleId;
    });
    const prev = slotsRef.current || slots;
    const next = normalizeRoleMainInSlots(removeRoleItemsFromSlots(prev, roleId, ""));
    commitRoleSlots(function() {
      return next;
    });
    showToast("\u5DF2\u53D6\u6D88" + (role && role.name ? "\u89D2\u8272\u300C" + role.name + "\u300D" : "\u89D2\u8272") + "\u5173\u8054\uFF0C\u89D2\u8272\u5E93\u8D44\u4EA7\u4E0D\u53D7\u5F71\u54CD", "info");
  }
  function selectRoleForMode(roleId) {
    if (!roleId) return;
    const role = (roles || []).find(function(r) {
      return r.id === roleId;
    });
    if (!role) return;
    const prev = slotsRef.current || slots;
    if (roleAssociated(prev, roleId)) {
      showToast("\u89D2\u8272\u300C" + role.name + "\u300D\u5DF2\u5728\u5F53\u524D\u53C2\u8003\u4E2D\uFF0C\u53EF\u5728\u89D2\u8272\u5361\u4E2D\u8C03\u6574\u53C2\u8003\u56FE", "info");
      return;
    }
    const total = countRefsInSlots(prev);
    const available = Math.max(0, maxRefs - total);
    if (available <= 0) {
      showToast("\u5F53\u524D\u53C2\u8003\u56FE\u5DF2\u5360\u6EE1 " + maxRefs + " \u5F20\uFF0C\u8BF7\u5148\u79FB\u9664\u5176\u4ED6\u53C2\u8003", "error");
      return;
    }
    const roleSlot = roleSlotOf(roleId, prev);
    let picks = smartRoleRefsClient(role, modeDef.id || effectiveMode);
    const totalCount = Number(role.refsCount || (Array.isArray(role.refs) ? role.refs.length : picks.length)) || picks.length;
    if (!picks.length) {
      showToast("\u89D2\u8272\u300C" + role.name + "\u300D\u8FD8\u6CA1\u6709\u53C2\u8003\u56FE\uFF1A\u5148\u5728\u89D2\u8272\u5E93\u751F\u6210\u6216\u4E0A\u4F20\u53C2\u8003\u56FE", "error");
      return;
    }
    let truncated = false;
    if (picks.length > available) {
      picks = picks.slice(0, available);
      truncated = true;
    }
    if (!picks.length) return;
    const items = picks.map(function(ref) {
      return roleRefToSlotItem(role, ref, roleSlot);
    });
    const next = normalizeRoleMainInSlots(insertRoleItemsInSlots(prev, roleId, roleSlot, items));
    commitRoleSlots(function() {
      return next;
    });
    setTargetSlot(roleSlot);
    showToast("\u5DF2\u5173\u8054\u89D2\u8272\u300C" + role.name + "\u300D\uFF0C\u9ED8\u8BA4\u542F\u7528 " + items.length + " / " + totalCount + " \u5F20" + (truncated ? "\uFF08\u53D7\u53C2\u8003\u56FE\u4E0A\u9650\u9650\u5236\uFF09" : "") + "\uFF1B\u53EF\u5728\u89D2\u8272\u5361\u4E2D\u5207\u6362\u6216\u7EE7\u7EED\u6DFB\u52A0\u89D2\u8272", "success");
  }
  return { restoreRolePlan, saveRolePlanForMode, commitRoleSlots, applySelectedRoleIds, applyAgentDraft, prepareRoleSlotsForMode, switchMode, switchEditKind, addRef, removeRef, roleRefsForSlots, roleSlotOf, roleAssociated, countRefsInSlots, toggleRoleRef, applyRoleSelection, setPrimaryRole, removeRole, selectRoleForMode };
}

// src/client/workbench/useWorkbenchHistory.js
function useWorkbenchHistory(showToast, workspace) {
  const [history, setHistory] = useState([]);
  const [historyView, setHistoryView] = useState([]);
  const [historyTotal, setHistoryTotal] = useState(0);
  const [historyMore, setHistoryMore] = useState(false);
  const [historyQuery, setHistoryQuery] = useState("");
  const [historyFavOnly, setHistoryFavOnly] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyLoadingMore, setHistoryLoadingMore] = useState(false);
  const historyFilterRef = useRef({ query: "", favorite: false });
  const historyFilterReady = useRef(false);
  const historySeqRef = useRef(0);
  const historyAbortRef = useRef(null);
  const prevWorkspaceRef = useRef("create");
  const historyRequestUrl = useCallback(function(offset, limit) {
    const f = historyFilterRef.current || {};
    let url = "/history?limit=" + limit + "&offset=" + offset;
    if (f.query) url += "&query=" + encodeURIComponent(f.query);
    if (f.favorite) url += "&favorite=1";
    return url;
  }, []);
  const refreshHistory = useCallback(function() {
    const seq = ++historySeqRef.current;
    if (historyAbortRef.current) {
      try {
        historyAbortRef.current.abort();
      } catch (e) {
      }
    }
    const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    historyAbortRef.current = ctrl;
    setHistoryLoading(true);
    const f = historyFilterRef.current || {};
    const unfiltered = !f.query && !f.favorite;
    return apiGet(historyRequestUrl(0, 30), ctrl ? { signal: ctrl.signal } : void 0).then(function(r) {
      if (seq !== historySeqRef.current) return;
      const items = r && r.items || [];
      setHistoryView(items);
      setHistoryTotal(r && r.total || 0);
      setHistoryMore(!!(items.length === 30 && (r.total || 0) > items.length));
      if (unfiltered) setHistory(items);
    }).catch(function(e) {
      if (seq !== historySeqRef.current || isAbortError(e)) return;
      showToast("\u8BFB\u53D6\u5386\u53F2\u5931\u8D25\uFF1A" + String(e.message || e), "error");
    }).finally(function() {
      if (seq === historySeqRef.current) setHistoryLoading(false);
    });
  }, [historyRequestUrl, showToast]);
  const refreshRecentHistory = useCallback(function() {
    return apiGet("/history?limit=30&offset=0").then(function(r) {
      setHistory(r && r.items || []);
    }).catch(function() {
    });
  }, []);
  const loadMoreHistory = useCallback(function() {
    if (historyLoadingMore) return Promise.resolve();
    const seq = historySeqRef.current;
    const ctrl = historyAbortRef.current;
    const offset = historyView.length;
    const f = historyFilterRef.current || {};
    const unfiltered = !f.query && !f.favorite;
    setHistoryLoadingMore(true);
    return apiGet(historyRequestUrl(offset, 30), ctrl ? { signal: ctrl.signal } : void 0).then(function(r) {
      if (seq !== historySeqRef.current) return;
      const incoming = r && r.items || [];
      const merge = function(prev) {
        const seen = new Set(prev.map(function(x) {
          return x.id;
        }));
        return prev.concat(incoming.filter(function(x) {
          return !seen.has(x.id);
        }));
      };
      setHistoryView(merge);
      if (unfiltered) setHistory(merge);
      setHistoryTotal(r && r.total || 0);
      setHistoryMore(!!(incoming.length === 30 && (r.total || 0) > offset + incoming.length));
    }).catch(function(e) {
      if (seq !== historySeqRef.current || isAbortError(e)) return;
      showToast("\u52A0\u8F7D\u66F4\u591A\u5386\u53F2\u5931\u8D25\uFF1A" + String(e.message || e), "error");
    }).finally(function() {
      setHistoryLoadingMore(false);
    });
  }, [historyRequestUrl, historyView.length, historyLoadingMore, showToast]);
  useEffect(function() {
    return function() {
      if (historyAbortRef.current) {
        try {
          historyAbortRef.current.abort();
        } catch (e) {
        }
      }
    };
  }, []);
  useEffect(function() {
    if (prevWorkspaceRef.current === workspace) return;
    prevWorkspaceRef.current = workspace;
    if (workspace !== "create") return;
    refreshHistory();
    const f = historyFilterRef.current || {};
    if (f.query || f.favorite) refreshRecentHistory();
  }, [workspace, refreshHistory, refreshRecentHistory]);
  useEffect(function() {
    historyFilterRef.current = { query: String(historyQuery || "").trim(), favorite: !!historyFavOnly };
    if (!historyFilterReady.current) {
      historyFilterReady.current = true;
      return;
    }
    const timer = setTimeout(function() {
      refreshHistory();
    }, 250);
    return function() {
      clearTimeout(timer);
    };
  }, [historyQuery, historyFavOnly, refreshHistory]);
  return {
    history,
    setHistory,
    historyView,
    setHistoryView,
    historyTotal,
    setHistoryTotal,
    historyMore,
    setHistoryMore,
    historyQuery,
    setHistoryQuery,
    historyFavOnly,
    setHistoryFavOnly,
    historyLoading,
    historyLoadingMore,
    historyFilterRef,
    historySeqRef,
    historyAbortRef,
    historyRequestUrl,
    refreshHistory,
    refreshRecentHistory,
    loadMoreHistory
  };
}

// src/client/workbench/useWorkbenchLibrary.js
function useWorkbenchLibrary(showToast) {
  const [library, setLibrary] = useState(null);
  const [libLoading, setLibLoading] = useState(false);
  const [libLoadingMore, setLibLoadingMore] = useState(false);
  const [shelfCat, setShelfCat] = useState("all");
  const [shelfSearch, setShelfSearch] = useState("");
  const refreshLibrary = useCallback(function() {
    setLibLoading(true);
    return apiGet("/library?summary=1&limit=200&offset=0").then(function(r) {
      const items = r && r.items || [];
      setLibrary({
        categories: r && r.categories || [],
        labels: r && r.labels || {},
        entries: groupLibraryItems(items),
        total: Number(r && r.total) || items.length,
        loaded: items.length
      });
    }).catch(function(e) {
      showToast("\u8BFB\u53D6\u7D20\u6750\u5E93\u5931\u8D25\uFF1A" + String(e.message || e), "error");
    }).finally(function() {
      setLibLoading(false);
    });
  }, [showToast]);
  const loadMoreLibrary = useCallback(function() {
    if (libLoadingMore || !library) return Promise.resolve();
    const offset = Number(library.loaded) || 0;
    setLibLoadingMore(true);
    return apiGet("/library?summary=1&limit=200&offset=" + offset).then(function(r) {
      const items = r && r.items || [];
      setLibrary(function(prev) {
        if (!prev) return prev;
        const existing = prev.entries || {};
        const merged = {};
        CATS.forEach(function(c) {
          merged[c] = (existing[c] || []).slice();
        });
        items.forEach(function(item) {
          if (!item || !item.category) return;
          if (!merged[item.category]) merged[item.category] = [];
          if (!merged[item.category].some(function(x) {
            return x.id === item.id;
          })) merged[item.category].push(item);
        });
        return Object.assign({}, prev, {
          entries: merged,
          total: Number(r && r.total) || prev.total,
          loaded: (Number(prev.loaded) || 0) + items.length
        });
      });
    }).catch(function(e) {
      showToast("\u52A0\u8F7D\u66F4\u591A\u7D20\u6750\u5931\u8D25\uFF1A" + String(e.message || e), "error");
    }).finally(function() {
      setLibLoadingMore(false);
    });
  }, [library, libLoadingMore, showToast]);
  return {
    library,
    setLibrary,
    libLoading,
    libLoadingMore,
    shelfCat,
    setShelfCat,
    shelfSearch,
    setShelfSearch,
    refreshLibrary,
    loadMoreLibrary
  };
}

// src/client/workbench/WorkbenchPanelChrome.js
function renderWorkbenchTopbar(v) {
  const { activeTasks, budgetInfo, hasKey, loadAll, onOpenBudget, onOpenSearch, providerCfg, providerLabel, runningJobCount, setShowConfig, setShowTasks, setWorkspace, showToast, visibleCreateTask, workspace } = v;
  const summary = budgetInfo && budgetInfo.summary ? budgetInfo.summary : null;
  const budgetValue = summary && Number(summary.sessionSpent) > 0 ? Number(summary.sessionSpent).toFixed(2) : summary && Number(summary.total) > 0 ? Number(summary.total).toFixed(2) : "";
  const budgetLabel = budgetValue ? "\u5DF2\u7528 " + budgetValue + " " + (summary.currency || "CNY") : "\u9884\u7B97";
  return h("header", { key: "top", className: "iwb-topbar" }, [
    h("div", { key: "brand", className: "iwb-brand" }, [
      h("div", { key: "logo", className: "iwb-logo" }, h(Icon, { name: "sparkles", size: 20 })),
      h("div", { key: "tx", className: "iwb-tx" }, [
        h("div", { key: "t", className: "iwb-title" }, "\u56FE\u7247\u521B\u4F5C\u5DE5\u4F5C\u53F0"),
        h("div", { key: "s", className: "iwb-subtitle" }, "\u521B\u4F5C\u4E0E\u672C\u5730\u8D44\u4EA7\u7BA1\u7406")
      ])
    ]),
    h("div", { key: "ws", className: "iwb-workspace-switch", role: "group", "aria-label": "\u5DE5\u4F5C\u533A\u5207\u6362" }, [
      h("button", {
        key: "create",
        type: "button",
        className: cx("iwb-ws-btn", workspace === "create" && "active"),
        "aria-pressed": workspace === "create",
        onClick: function() {
          setWorkspace("create");
        }
      }, [h(Icon, { key: "i", name: "image", size: 14 }), "\u56FE\u7247\u521B\u4F5C"]),
      h("button", {
        key: "assets",
        type: "button",
        className: cx("iwb-ws-btn", workspace === "assets" && "active"),
        "aria-pressed": workspace === "assets",
        onClick: function() {
          setWorkspace("assets");
        }
      }, [h(Icon, { key: "i", name: "layers", size: 14 }), "\u7D20\u6750\u5E93"]),
      h("button", {
        key: "role",
        type: "button",
        className: cx("iwb-ws-btn", workspace === "role" && "active"),
        "aria-pressed": workspace === "role",
        onClick: function() {
          setWorkspace("role");
        }
      }, [h(Icon, { key: "i", name: "user", size: 14 }), "\u89D2\u8272\u5E93"])
    ]),
    h("div", { key: "right", className: "iwb-top-actions" }, [
      h("div", { key: "tools", className: "iwb-top-tools" }, [
        onOpenSearch ? h("button", {
          key: "search",
          type: "button",
          className: "iwb-btn iwb-search-open",
          title: "\u81EA\u7136\u8BED\u8A00\u641C\u7D22\u5386\u53F2 / \u7D20\u6750 / \u89D2\u8272\u7248\u672C / \u5206\u955C\uFF08Ctrl+K\uFF09",
          "aria-label": "\u5168\u5C40\u641C\u7D22",
          onClick: onOpenSearch
        }, [h(Icon, { key: "i", name: "search", size: 14 }), h("span", { key: "t", className: "iwb-top-label iwb-search-open-label" }, "\u641C\u7D22")]) : null,
        onOpenBudget ? h("button", {
          key: "budget",
          type: "button",
          className: "iwb-btn iwb-budget-open",
          title: "\u9884\u7B97\u4E0E\u6D88\u8D39\uFF08\u4F1A\u8BDD / \u9879\u76EE\u6D88\u8D39\u7EDF\u8BA1\u4E0E\u9884\u7B97\u4E0A\u9650\uFF09",
          "aria-label": "\u9884\u7B97\u4E0E\u6D88\u8D39",
          onClick: onOpenBudget
        }, [h(Icon, { key: "i", name: "tasks", size: 14 }), h("span", { key: "t", className: "iwb-top-label iwb-budget-open-label" }, budgetLabel)]) : null,
        h("button", {
          key: "rightbar",
          type: "button",
          className: "iwb-btn iwb-rb-open",
          title: "\u5728\u53F3\u4FA7\u680F\u6253\u5F00\u56FE\u7247\u5DE5\u4F5C\u53F0\uFF0C\u8FB9\u804A\u8FB9\u770B",
          "aria-label": "\u53F3\u4FA7\u680F",
          onClick: function() {
            openRightbarWorkbenchFromMain(function(e) {
              showToast("\u65E0\u6CD5\u6253\u5F00\u53F3\u4FA7\u680F\uFF1A" + String(e && e.message || e), "error");
            });
          }
        }, [h(Icon, { key: "i", name: "expand", size: 14 }), h("span", { key: "t", className: "iwb-top-label" }, "\u53F3\u4FA7\u680F")])
      ]),
      h("div", { key: "status", className: "iwb-top-status" }, [
        h("button", {
          key: "tasks",
          type: "button",
          className: cx("iwb-btn iwb-task-entry", (visibleCreateTask || activeTasks.role) && "active"),
          title: "\u5168\u5C40\u4EFB\u52A1\u4E2D\u5FC3",
          "aria-label": "\u5168\u5C40\u4EFB\u52A1\u4E2D\u5FC3",
          onClick: function() {
            setShowTasks(true);
          }
        }, [
          visibleCreateTask || activeTasks.role ? h("span", { key: "s", className: "iwb-spinner" }) : h(Icon, { key: "i", name: "tasks", size: 14 }),
          h("span", { key: "t", className: "iwb-task-label" }, visibleCreateTask && visibleCreateTask.stage || activeTasks.role && activeTasks.role.stage || "\u4EFB\u52A1"),
          runningJobCount > 0 ? h("span", { key: "b", className: "iwb-task-count" }, String(runningJobCount)) : null
        ]),
        h("span", { key: "div", className: "iwb-top-divider", "aria-hidden": true }),
        h("button", {
          key: "status",
          type: "button",
          className: cx("iwb-status-pill", !hasKey && "warn"),
          title: hasKey ? "\u6A21\u578B\u8BBE\u7F6E \xB7 Key " + (providerCfg.keyHint || "\u5DF2\u4FDD\u5B58") : "\u8FD8\u6CA1\u6709\u586B\u5199 API Key\uFF0C\u70B9\u51FB\u914D\u7F6E\u6A21\u578B",
          "aria-label": "\u6A21\u578B\u8BBE\u7F6E",
          onClick: function() {
            setShowConfig(true);
          }
        }, [
          h("span", { key: "dot", className: cx("iwb-status-dot", hasKey ? "ok" : "bad") }),
          h("span", { key: "t", className: "iwb-status-provider", title: providerLabel }, providerLabel),
          h("span", { key: "k", className: hasKey ? "iwb-key-ok" : "iwb-key-bad" }, hasKey ? "\u5DF2\u8FDE\u63A5" : "\u672A\u914D\u7F6E"),
          h("span", { key: "g", className: "iwb-status-gear" }, h(Icon, { name: "gear", size: 13 }))
        ]),
        h(
          "button",
          { key: "refresh", type: "button", className: "iwb-icon-btn", title: "\u5237\u65B0\u6570\u636E", "aria-label": "\u5237\u65B0\u6570\u636E", onClick: function() {
            loadAll();
          } },
          h(Icon, { name: "refresh", size: 16 })
        )
      ])
    ])
  ]);
}

// src/client/workbench/WorkbenchPanelCreateView.js
function renderCreateWorkspace(v) {
  const { MemoPromptPanel: MemoPromptPanel2, MemoResultsPanel: MemoResultsPanel2, MemoShelf: MemoShelf2, MemoSlotGrid: MemoSlotGrid2, aspect, aspectLabels, aspects, busy, compareA, composeError, composeLoading, composition, config, count, editKind, effectiveMode, error, history, historyFavOnly, historyLoading, historyLoadingMore, historyMore, historyQuery, historyTotal, historyView, job, libLoading, libLoadingMore, library, loadAll, loadMoreHistory, loadMoreLibrary, loading, maxRefs, mode, modeDef, modeLabel, modes, options, projects, prompt, providerCap, providerLabel, refCount, refreshHistory, requirement, resetRequirement, resolution, resolutions, rolePlansRef, roles, selectedProject, setAspect, setCount, setHistoryFavOnly, setHistoryQuery, setPrompt, setResolution, setShelfCat, setShelfSearch, setStyle, setTargetSlot, setTransparent, shelfCat, shelfSearch, shelfVisible, showToast, simpleMode, slots, stableAnalyzeRef, stableAnalyzeRefs, stableAnalyzeReference, stableApplyRoleSelection, stableBatchReview, stableApplyTemplate, stableOpenPreferences, stableAssistPrompt, stableCancel, stableCompareHistory, stableCreativeChat, stableDeleteHistory, stableDeleteTemplate, stableDownloadHistory, stableFillCurrentToChat, stableFillRecordToChat, stableGenerate, stableManageLibrary, stableOnOpenImage, stableOnShelfError, stableOpenProjectModal, stableOpenReview, stableOpenRoleRef, stableOpenSaveAsset, stableOpenSaveTemplate, stablePickEntry, stablePickGallery, stablePickHistoryEntry, stableRemoveRef, stableRemoveRole, stableRestoreRolePlan, stableRetryHistory, stableReuseParams, stableReuseRecord, stableSelectProject, stableSelectRoleForMode, stableSetHistoryBaseline, stableSetPrimaryRole, stableSwitchEditKind, stableToggleFavorite, stableToggleRoleRef, stableToggleTemplateFavorite, stableUploadFiles, stableViewPrompt, state, style, switchMode, targetSlot, templates, transparent, updateRequirement, uploading } = v;
  return h(React.Fragment, { key: "create-workspace" }, [
    h("div", { key: "modes", className: "iwb-modebar" }, [
      h("div", { key: "tabs", className: "iwb-mode-tabs", role: "tablist", "aria-label": "\u521B\u4F5C\u6A21\u5F0F" }, modes.map(function(m, index) {
        const mid = m.id || m;
        const active = mode === mid;
        return h("button", {
          key: mid,
          type: "button",
          role: "tab",
          "aria-selected": active,
          tabIndex: active ? 0 : -1,
          className: cx("iwb-mode-tab", active && "active"),
          title: m.goal || m.label || "",
          onClick: function() {
            switchMode(mid);
          },
          onKeyDown: function(ev) {
            if (ev.key !== "ArrowRight" && ev.key !== "ArrowLeft") return;
            ev.preventDefault();
            const ids = modes.map(function(x) {
              return x.id || x;
            });
            const nextIndex = (index + (ev.key === "ArrowRight" ? 1 : ids.length - 1)) % ids.length;
            switchMode(ids[nextIndex]);
            const tabs = ev.currentTarget.parentNode ? ev.currentTarget.parentNode.querySelectorAll('[role="tab"]') : [];
            if (tabs[nextIndex] && typeof tabs[nextIndex].focus === "function") tabs[nextIndex].focus();
          }
        }, [h(Icon, { key: "i", name: m.icon || "sparkles", size: 14 }), h("span", { key: "t" }, m.label || mid)]);
      })),
      h("div", { key: "goal", className: "iwb-mode-goal", title: modeDef.goal || "" }, modeDef.goal || "")
    ]),
    error ? h("div", { key: "error", className: "iwb-error-banner" }, [
      h("span", { key: "t" }, "\u52A0\u8F7D\u5931\u8D25\uFF1A" + error),
      h("button", { key: "b", type: "button", className: "iwb-btn small", onClick: loadAll }, "\u91CD\u8BD5")
    ]) : null,
    loading && !state ? h("div", { key: "loading", className: "iwb-loading" }, [h("span", { key: "s", className: "iwb-spinner" }), "\u8F7D\u5165\u5DE5\u4F5C\u53F0\u2026"]) : null,
    h("div", { key: "workspace", className: cx("iwb-workspace", !shelfVisible && "iwb-workspace-no-shelf") }, [
      shelfVisible ? h(MemoShelf2, {
        key: "shelf",
        library,
        loading: libLoading || loading && !library,
        category: shelfCat,
        setCategory: setShelfCat,
        search: shelfSearch,
        setSearch: setShelfSearch,
        targetSlot,
        libraryRoot: state && state.paths && state.paths.libraryRoot,
        libraryHasMore: !!(library && Number(library.loaded) < Number(library.total)),
        libraryLoadingMore: libLoadingMore,
        onLoadMoreLibrary: loadMoreLibrary,
        roles,
        history,
        onPick: stablePickEntry,
        onPickRole: stableSelectRoleForMode,
        onPickHistory: stablePickHistoryEntry,
        onPickGallery: stablePickGallery,
        onUploadFiles: stableUploadFiles,
        uploading,
        onManageLibrary: stableManageLibrary,
        toast: showToast,
        onError: stableOnShelfError
      }) : null,
      h("main", { key: "canvas", className: "iwb-canvas" }, [
        h("div", { key: "canvas-inner", className: "iwb-canvas-inner" }, [
          h(MemoSlotGrid2, {
            key: "slots",
            modeDef,
            slots,
            targetSlot,
            setTargetSlot,
            onRemove: stableRemoveRef,
            onUploadFiles: stableUploadFiles,
            roles,
            onSelectRole: stableSelectRoleForMode,
            onToggleRoleRef: stableToggleRoleRef,
            onApplyRoleSelection: stableApplyRoleSelection,
            onSetPrimaryRole: stableSetPrimaryRole,
            onRemoveRole: stableRemoveRole,
            hasSavedRolePlan: !!(rolePlansRef.current && rolePlansRef.current[effectiveMode] && rolePlansRef.current[effectiveMode].length),
            onRestoreRolePlan: stableRestoreRolePlan,
            onAnalyzeRef: stableAnalyzeRef,
            onAnalyzeRefs: stableAnalyzeRefs,
            refCount,
            maxRefs,
            simple: simpleMode,
            hasShelf: shelfVisible
          }),
          !simpleMode ? h("details", { key: "tips", className: "iwb-tips" }, [
            h("summary", { key: "t", className: "iwb-tips-title" }, modeLabel + " \xB7 \u4F7F\u7528\u63D0\u793A"),
            h("div", { key: "g", className: "iwb-tips-grid" }, [
              ["\u69FD\u4F4D", "\u5148\u70B9\u4E2D\u95F4\u53C2\u8003\u69FD\u4F4D\uFF0C\u518D\u70B9\u5DE6\u4FA7\u7D20\u6750\uFF1B\u518D\u6B21\u70B9\u51FB\u540C\u4E00\u7D20\u6750\u53EF\u79FB\u9664\u3002"],
              ["\u539F\u56FE", "\u5C40\u90E8\u4FEE\u6539 / \u98CE\u683C\u91CD\u7ED8 / \u6362\u88C5\u9700\u8981\u201C\u539F\u56FE\u201D\uFF0C\u53EF\u4EE5\u4ECE\u672C\u5730\u7D20\u6750\u6216\u4E0A\u4F20\u6DFB\u52A0\u3002"],
              [providerLabel, "\u6700\u591A " + maxRefs + " \u5F20\u53C2\u8003\u56FE\uFF1B\u5355\u6B21\u8BF7\u6C42 " + (Number(providerCap.maxImagesPerRequest) || 1) + " \u5F20\uFF0C\u591A\u5F20\u4F1A\u6309\u4EFB\u52A1\u62C6\u5206\u3002"],
              ["\u63D0\u793A\u8BCD", "\u5B8C\u6574\u63D0\u793A\u8BCD\u8FC7\u957F\u65F6\u4F1A\u81EA\u52A8\u538B\u7F29\u4E3A\u7CBE\u7B80\u7248\u53D1\u9001\uFF0C\u53EF\u5728\u53F3\u4FA7\u9884\u89C8\u3002"]
            ].map(function(x) {
              return h("div", { key: x[0], className: "iwb-tip" }, [h("b", { key: "b" }, x[0]), h("span", { key: "s" }, x[1])]);
            }))
          ]) : null
        ])
      ]),
      h(MemoPromptPanel2, {
        key: "prompt",
        simple: simpleMode,
        modeDef,
        editKind: mode === "edit" ? editKind : "",
        onEditKind: stableSwitchEditKind,
        prompt,
        setPrompt,
        requirement,
        defaultRequirement: modeDef.requirement || "",
        setRequirement: updateRequirement,
        onResetRequirement: resetRequirement,
        style,
        setStyle,
        aspect,
        setAspect,
        resolution,
        setResolution,
        count,
        setCount,
        transparent,
        setTransparent,
        composition,
        composeLoading,
        composeError,
        busy,
        job,
        onGenerate: stableGenerate,
        onCancel: stableCancel,
        onFillChat: stableFillCurrentToChat,
        maxRefs,
        config,
        providerCapabilities: Object.assign({}, providerCap, {
          supportsTransparent: options.supportsTransparent,
          maxImagesPerRequest: options.maxImagesPerRequest || providerCap.maxImagesPerRequest
        }),
        providerLabel,
        aspects,
        aspectLabels,
        resolutions,
        templates,
        styles: options.styles || STYLE_PRESETS,
        styleGroups: options.styleGroups || STYLE_GROUP_LABELS,
        promptAssist: options.promptAssist || null,
        project: selectedProject,
        projects,
        onSelectProject: stableSelectProject,
        onOpenProjectManager: stableOpenProjectModal,
        onAssist: stableAssistPrompt,
        onCreativeChat: stableCreativeChat,
        onOpenPreferences: stableOpenPreferences,
        onApplyTemplate: stableApplyTemplate,
        onSaveTemplate: stableOpenSaveTemplate,
        onToggleTemplateFavorite: stableToggleTemplateFavorite,
        onDeleteTemplate: stableDeleteTemplate
      })
    ]),
    h(MemoResultsPanel2, {
      key: "results",
      history: historyView,
      job,
      onReuse: stableReuseRecord,
      onFillChat: stableFillRecordToChat,
      onOpenImage: stableOnOpenImage,
      onRefresh: refreshHistory,
      onFavorite: stableToggleFavorite,
      onDelete: stableDeleteHistory,
      onReuseParams: stableReuseParams,
      onRetry: stableRetryHistory,
      onRetrySuggestion: stableRetryHistory,
      busy,
      query: historyQuery,
      onQueryChange: setHistoryQuery,
      favoriteOnly: historyFavOnly,
      onFavoriteOnlyChange: setHistoryFavOnly,
      loading: historyLoading,
      total: historyTotal,
      hasMore: historyMore,
      loadingMore: historyLoadingMore,
      onLoadMore: loadMoreHistory,
      onDownload: stableDownloadHistory,
      onSaveAsset: stableOpenSaveAsset,
      onUseAsRoleRef: stableOpenRoleRef,
      onSetBaseline: stableSetHistoryBaseline,
      onCompare: stableCompareHistory,
      onViewPrompt: stableViewPrompt,
      onReview: stableOpenReview,
      onAnalyzeReference: stableAnalyzeReference,
      onBatchReview: stableBatchReview,
      compareAId: compareA ? compareA.id : ""
    })
  ]);
}

// src/client/modals/ReferenceBatchModal.js
function ReferenceBatchModal(props) {
  const state = props.state || {};
  const busy = !!state.busy;
  const result = state.result || null;
  const error = state.error || "";
  const dialogRef = useRef(null);
  useDialogA11y(!!props.state, function() {
    if (!busy && props.onClose) props.onClose();
  }, dialogRef);
  if (!props.state) return null;
  const items = result && Array.isArray(result.items) ? result.items : [];
  return h("div", {
    className: "iwb-modal-overlay",
    onMouseDown: function(e) {
      if (e.target === e.currentTarget && !busy && props.onClose) props.onClose();
    }
  }, h("div", { className: "iwb-modal iwb-refbatch-modal", ref: dialogRef, tabIndex: -1, role: "dialog", "aria-modal": true, "aria-labelledby": "iwb-refbatch-title" }, [
    h("div", { key: "head", className: "iwb-modal-head" }, [
      h("div", { key: "t" }, [
        h("div", { key: "a", id: "iwb-refbatch-title", className: "iwb-modal-title" }, "\u6279\u91CF AI \u7406\u89E3\u53C2\u8003\u56FE"),
        h("div", { key: "b", className: "iwb-modal-sub" }, "\u4E00\u6B21\u5206\u6790\u591A\u5F20\u53C2\u8003\u56FE\u5E76\u6C47\u603B\u53EF\u590D\u7528\u7684\u753B\u9762\u4FE1\u606F")
      ]),
      h("button", { key: "x", type: "button", className: "iwb-icon-btn", "aria-label": "\u5173\u95ED\u6279\u91CF\u53C2\u8003\u56FE\u7406\u89E3", disabled: busy, onClick: props.onClose, title: "\u5173\u95ED" }, h(Icon, { name: "x", size: 18 }))
    ]),
    h("div", { key: "body", className: "iwb-modal-body iwb-refbatch-body" }, [
      busy ? h("div", { key: "busy", className: "iwb-review-state" }, [h("span", { key: "s", className: "iwb-spinner" }), "\u6B63\u5728\u9010\u5F20\u5206\u6790\u53C2\u8003\u56FE\u2026"]) : error ? h("div", { key: "err", className: "iwb-review-state bad" }, [
        h("div", { key: "m", className: "iwb-validation" }, error),
        h("div", { key: "acts", className: "iwb-row" }, [
          h("button", { key: "r", type: "button", className: "iwb-btn tiny primary", onClick: function() {
            if (props.onRetry) props.onRetry();
          } }, "\u91CD\u8BD5"),
          h("button", { key: "x", type: "button", className: "iwb-btn tiny", onClick: props.onClose }, "\u5173\u95ED")
        ])
      ]) : result ? h("div", { key: "res", className: "iwb-refbatch-res" }, [
        h("div", { key: "summary", className: "iwb-review-summary" }, [
          h("span", { key: "t", className: "iwb-pill ok" }, "\u5171 " + (result.total || items.length) + " \u5F20"),
          h("span", { key: "a", className: "iwb-pill" }, "\u65B0\u5206\u6790 " + (result.analyzed || 0)),
          h("span", { key: "c", className: "iwb-pill" }, "\u7F13\u5B58 " + (result.cached || 0)),
          result.failed ? h("span", { key: "f", className: "iwb-pill lock" }, "\u5931\u8D25 " + result.failed) : null
        ]),
        h("div", { key: "rows", className: "iwb-refbatch-list" }, items.map(function(item, index) {
          const a = item.analysis || null;
          return h("div", { key: index, className: "iwb-refbatch-item" }, [
            h("div", { key: "top", className: "iwb-row" }, [
              h("span", { key: "n", className: "iwb-task-stage" }, item.name || "\u53C2\u8003\u56FE " + (index + 1)),
              item.ok ? item.cached ? h("span", { key: "c", className: "iwb-pill" }, "\u7F13\u5B58") : null : h("span", { key: "f", className: "iwb-pill lock" }, "\u5931\u8D25")
            ]),
            !item.ok ? h("div", { key: "e", className: "iwb-live-err" }, item.error || "\u5206\u6790\u5931\u8D25") : null,
            a ? h("div", { key: "body", className: "iwb-refbatch-content" }, [
              h("div", { key: "s", className: "iwb-refbatch-summary" }, a.summary || a.subject || "\uFF08\u65E0\u6458\u8981\uFF09"),
              a.tags && a.tags.length ? h("div", { key: "tags", className: "iwb-row iwb-refanalyze-tags" }, a.tags.map(function(t) {
                return h("span", { key: t, className: "iwb-chip" }, t);
              })) : null,
              a.suggestedPrompt && props.onApplyPrompt ? h("div", { key: "acts", className: "iwb-row" }, [
                h("button", {
                  key: "p",
                  type: "button",
                  className: "iwb-btn tiny",
                  title: "\u628A\u8FD9\u6761\u5EFA\u8BAE\u63D0\u793A\u8BCD\u586B\u5165\u5DE5\u4F5C\u53F0",
                  onClick: function() {
                    props.onApplyPrompt(a);
                  }
                }, "\u586B\u5165\u63D0\u793A\u8BCD")
              ]) : null
            ]) : null
          ]);
        }))
      ]) : h("div", { key: "idle", className: "iwb-review-state" }, "\u6682\u65E0\u6279\u91CF\u5206\u6790\u7ED3\u679C")
    ]),
    h("div", { key: "foot", className: "iwb-modal-foot" }, [
      h("div", { key: "note", className: "iwb-foot-note" }, "\u6279\u91CF\u7406\u89E3\u4F7F\u7528 DSH \u5F53\u524D\u89C6\u89C9\u6A21\u578B\uFF1B\u540C\u4E00\u56FE\u7247\u4E0E\u4E0A\u4E0B\u6587\u4F1A\u590D\u7528\u7F13\u5B58\u3002"),
      h("div", { key: "acts", className: "iwb-row" }, [
        h("button", { key: "close", type: "button", className: "iwb-btn primary", onClick: props.onClose }, "\u5173\u95ED")
      ])
    ])
  ]));
}

// src/client/workbench/WorkbenchPanelModalsView.js
function renderWorkbenchModals(v) {
  const { MemoConfigModal: MemoConfigModal2, applyRefAnalysisPrompt, applyRefAnalysisSettings, applyReviewPrompt, assetSaveTarget, closeCompare, compareA, compareB, genConfirm, handleAssetSaved, handleProjectDeleted, handleProjectsChanged, handleRoleRefSaved, lightbox, lightboxRef, openJobWorkspace, projectId, projects, promptViewRecord, refAnalyzeState, refreshJobs, refreshProjects, reviewState, roleRefTarget, roles, runImageReview, runReferenceAnalyze, saveRefAnalysisAsset, saveTemplateDraft, selectProject, setAssetSaveTarget, setLightbox, setPromptViewRecord, setRefAnalyzeState, setReviewState, setRoleRefTarget, setShowProjectModal, setShowTasks, setTemplateDraft, showConfig, showProjectModal, showTasks, showToast, stableApplyProjectShot, stableCancelTaskJob, stableCloseConfig, stableOnSavedConfig, stableOnStorageSaved, taskCancelBusy, taskJobs, taskJobsBusy, templateDraft, toast } = v;
  return [
    h(MemoConfigModal2, {
      key: "config",
      open: showConfig,
      onClose: stableCloseConfig,
      onSaved: stableOnSavedConfig,
      onStorageSaved: stableOnStorageSaved,
      sessionId: v.sessionId || "",
      projectId: projectId || "",
      toast: showToast
    }),
    templateDraft ? h(TemplateSaveModal, {
      key: "template-save",
      draft: templateDraft,
      onClose: function() {
        setTemplateDraft(null);
      },
      onSave: saveTemplateDraft
    }) : null,
    assetSaveTarget ? h(SaveHistoryAssetModal, {
      key: "save-asset",
      record: assetSaveTarget,
      toast: showToast,
      onClose: function() {
        setAssetSaveTarget(null);
      },
      onSaved: handleAssetSaved
    }) : null,
    roleRefTarget && roleRefTarget.record ? h(HistoryToRoleRefModal, {
      key: "role-ref",
      record: roleRefTarget.record,
      mode: roleRefTarget.mode || "ref",
      defaultRoleId: roleRefTarget.defaultRoleId || "",
      defaultRefRole: roleRefTarget.defaultRefRole || "",
      defaultLabel: roleRefTarget.defaultLabel || "",
      roles,
      toast: showToast,
      onClose: function() {
        setRoleRefTarget(null);
      },
      onSaved: handleRoleRefSaved
    }) : null,
    h(CompareModal, {
      key: "compare-history",
      a: compareA,
      b: compareB,
      onClose: closeCompare,
      onAnalyzeReference: v.stableAnalyzeReference,
      onApplyPrompt: v.applyReviewPrompt
    }),
    v.reviewBatchState ? h(BatchReviewModal, {
      key: "batch-review",
      state: v.reviewBatchState,
      onClose: v.stableCloseBatchReview
    }) : null,
    h(TaskCenterModal, {
      key: "task-center",
      open: showTasks,
      jobs: taskJobs,
      loading: taskJobsBusy,
      cancelBusy: taskCancelBusy,
      onClose: function() {
        setShowTasks(false);
      },
      onRefresh: function() {
        refreshJobs();
      },
      onCancel: stableCancelTaskJob,
      onOpenWorkspace: openJobWorkspace
    }),
    h(GenerateConfirmModal, {
      key: "create-confirm",
      request: genConfirm.request,
      busy: genConfirm.busy,
      error: genConfirm.error,
      onCancel: genConfirm.cancel,
      onConfirm: genConfirm.confirm
    }),
    promptViewRecord ? h(PromptDetailModal, {
      key: "prompt-detail",
      record: promptViewRecord,
      onClose: function() {
        setPromptViewRecord(null);
      }
    }) : null,
    reviewState && reviewState.record ? h(ImageReviewModal, {
      key: "ai-review",
      state: reviewState,
      onClose: function() {
        setReviewState(null);
      },
      onRun: function() {
        runImageReview(reviewState.record, true);
      },
      onApplyPrompt: applyReviewPrompt,
      onRetrySuggestion: function(prompt) {
        const record = reviewState.record;
        setReviewState(null);
        if (v.stableRetrySuggestion) v.stableRetrySuggestion(record, prompt);
      }
    }) : null,
    refAnalyzeState && refAnalyzeState.ref ? h(ReferenceAnalyzeModal, {
      key: "ref-analyze",
      state: refAnalyzeState,
      onClose: function() {
        setRefAnalyzeState(null);
      },
      onRetry: function() {
        runReferenceAnalyze(refAnalyzeState.ref, true);
      },
      onApplyPrompt: applyRefAnalysisPrompt,
      onApplySettings: applyRefAnalysisSettings,
      onSaveAsset: saveRefAnalysisAsset
    }) : null,
    v.refBatchState ? h(ReferenceBatchModal, {
      key: "ref-batch",
      state: v.refBatchState,
      onClose: function() {
        if (v.setRefBatchState) v.setRefBatchState(null);
      },
      onRetry: function() {
        if (v.stableAnalyzeRefs && v.refBatchState.refs) v.stableAnalyzeRefs(v.refBatchState.refs);
      },
      onApplyPrompt: function(analysis) {
        if (v.setRefBatchState) v.setRefBatchState(null);
        applyRefAnalysisPrompt(analysis);
      }
    }) : null,
    h(ProjectManagerModal, {
      key: "project-manager",
      open: showProjectModal,
      projects,
      activeId: projectId,
      onClose: function() {
        setShowProjectModal(false);
      },
      onChanged: function(_items, focus) {
        refreshProjects().then(function(items) {
          handleProjectsChanged(items, focus);
        });
      },
      onSelect: function(id) {
        selectProject(id);
      },
      onDelete: handleProjectDeleted,
      onApplyShot: stableApplyProjectShot,
      toast: showToast
    }),
    toast ? h("div", { key: "toast", className: cx("iwb-toast", toast.kind) }, toast.message) : null,
    lightbox ? h("div", {
      key: "lb",
      className: "iwb-lightbox",
      ref: lightboxRef,
      tabIndex: -1,
      role: "dialog",
      "aria-modal": true,
      "aria-label": "\u56FE\u7247\u9884\u89C8",
      onMouseDown: function(e) {
        if (e.target === e.currentTarget) setLightbox(null);
      }
    }, [
      h("button", { key: "x", type: "button", className: "iwb-icon-btn iwb-lightbox-close", "aria-label": "\u5173\u95ED\u56FE\u7247\u9884\u89C8", onClick: function() {
        setLightbox(null);
      } }, h(Icon, { name: "x", size: 20 })),
      lightbox.ref && typeof runReferenceAnalyze === "function" ? h("button", {
        key: "analyze",
        type: "button",
        className: "iwb-btn small iwb-lightbox-analyze",
        onClick: function() {
          const ref = lightbox.ref;
          setLightbox(null);
          runReferenceAnalyze(ref);
        }
      }, [h(Icon, { key: "i", name: "sparkles", size: 13 }), "AI \u7406\u89E3"]) : null,
      h("div", { key: "in", className: "iwb-lightbox-inner" }, [
        h(ZoomableImage, { key: "im", path: lightbox.path || "", alt: lightbox.caption || "", kind: "app" }),
        lightbox.caption ? h("div", { key: "cap", className: "iwb-lightbox-cap" }, lightbox.caption) : null
      ])
    ]) : null
  ];
}

// src/client/workbench/WorkbenchPanel.js
function findModeDef(modes, id) {
  if (modes && Array.isArray(modes)) {
    for (let i = 0; i < modes.length; i++) if (modes[i].id === id) return modes[i];
  }
  return FALLBACK_MODES[id] || FALLBACK_MODES.free;
}
function fallbackModes() {
  return MODE_ORDER.map(function(id) {
    return FALLBACK_MODES[id];
  });
}
function pageVisible() {
  try {
    return typeof document === "undefined" || document.visibilityState !== "hidden";
  } catch (e) {
    return true;
  }
}
var MemoShelf = React.memo(Shelf);
var MemoSlotGrid = React.memo(SlotGrid);
var MemoPromptPanel = React.memo(PromptPanel);
var MemoResultsPanel = React.memo(ResultsPanel);
var MemoConfigModal = React.memo(ConfigModal);
function WorkbenchPanel(props) {
  const openConversation = props && props.openConversation;
  const activeSessionId = useActiveSessionId();
  const [state, setState] = useState(null);
  const [dataWarnings, setDataWarnings] = useState([]);
  const [roles, setRoles] = useState([]);
  const [rolesTotal, setRolesTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [contextReady, setContextReady] = useState(false);
  const activeTasks = useActiveTasks();
  const genConfirm = useGenerateConfirm();
  const [mode, setMode] = useState("free");
  const [editKind, setEditKind] = useState("edit");
  const [prompt, setPrompt] = useState(FALLBACK_MODES.free.prompt);
  const [drafts, setDrafts] = useState({});
  const [requirementEdits, setRequirementEdits] = useState({});
  const [style, setStyle] = useState("");
  const [aspect, setAspect] = useState("3:4");
  const [resolution, setResolution] = useState("1K");
  const [count, setCount] = useState(1);
  const [transparent, setTransparent] = useState(false);
  const [slots, setSlots] = useState(emptySlots);
  const slotsRef = useRef(slots);
  slotsRef.current = slots;
  const rolePlansRef = useRef({});
  const rolePlanRestoreKeyRef = useRef("");
  const [targetSlot, setTargetSlot] = useState("character");
  const [uploading, setUploading] = useState(false);
  const [showConfig, setShowConfig] = useState(false);
  const [workspace, setWorkspace] = useState("create");
  const [toast, setToast] = useState(null);
  const [lightbox, setLightbox] = useState(null);
  const [composition, setComposition] = useState(null);
  const [composeLoading, setComposeLoading] = useState(false);
  const [composeError, setComposeError] = useState("");
  const [job, setJob] = useState(null);
  const [templates, setTemplates] = useState([]);
  const [templateDraft, setTemplateDraft] = useState(null);
  const [projects, setProjects] = useState([]);
  const [projectId, setProjectId] = useState("");
  const [showProjectModal, setShowProjectModal] = useState(false);
  const [activeShotId, setActiveShotId] = useState("");
  const [reviewState, setReviewState] = useState(null);
  const [reviewBatchState, setReviewBatchState] = useState(null);
  const [refAnalyzeState, setRefAnalyzeState] = useState(null);
  const [refBatchState, setRefBatchState] = useState(null);
  const [draftChange, setDraftChange] = useState(null);
  const [draftDiffOpen, setDraftDiffOpen] = useState(false);
  const [draftUndoBusy, setDraftUndoBusy] = useState(false);
  const [showPreferences, setShowPreferences] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [showBudget, setShowBudget] = useState(false);
  const [budgetInfo, setBudgetInfo] = useState(null);
  const refreshBudget = useCallback(function() {
    const params = [];
    if (activeSessionId) params.push("sessionId=" + encodeURIComponent(activeSessionId));
    if (projectId) params.push("projectId=" + encodeURIComponent(projectId));
    return apiGet("/budget" + (params.length ? "?" + params.join("&") : "")).then(function(r) {
      setBudgetInfo(r || null);
      return r;
    }).catch(function() {
      return null;
    });
  }, [activeSessionId, projectId]);
  useEffect(function() {
    refreshBudget();
  }, [refreshBudget]);
  useEffect(function() {
    function onKey(ev) {
      if ((ev.ctrlKey || ev.metaKey) && String(ev.key || "").toLowerCase() === "k") {
        ev.preventDefault();
        setShowSearch(true);
      }
    }
    document.addEventListener("keydown", onKey);
    return function() {
      document.removeEventListener("keydown", onKey);
    };
  }, []);
  const contextDraftRevRef = useRef(0);
  const pendingRoleIdsRef = useRef(null);
  const [assetSaveTarget, setAssetSaveTarget] = useState(null);
  const [roleRefTarget, setRoleRefTarget] = useState(null);
  const baselineBusyRef = useRef(false);
  const [compareA, setCompareA] = useState(null);
  const [compareB, setCompareB] = useState(null);
  const [promptViewRecord, setPromptViewRecord] = useState(null);
  const [showTasks, setShowTasks] = useState(false);
  const [taskJobs, setTaskJobs] = useState([]);
  const [taskJobsBusy, setTaskJobsBusy] = useState(false);
  const [taskCancelBusy, setTaskCancelBusy] = useState("");
  const initRef = useRef(false);
  const toastTimer = useRef(null);
  const lightboxRef = useRef(null);
  useDialogA11y(!!lightbox, function() {
    setLightbox(null);
  }, lightboxRef);
  const showToast = useCallback(function(message, kind) {
    setToast({ message: String(message || ""), kind: kind || "info" });
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(function() {
      setToast(null);
    }, 3200);
  }, []);
  useEffect(function() {
    return function() {
      clearTimeout(toastTimer.current);
    };
  }, []);
  const {
    history,
    setHistory,
    historyView,
    setHistoryView,
    historyTotal,
    setHistoryTotal,
    historyMore,
    setHistoryMore,
    historyQuery,
    setHistoryQuery,
    historyFavOnly,
    setHistoryFavOnly,
    historyLoading,
    historyLoadingMore,
    historyFilterRef,
    historySeqRef,
    historyAbortRef,
    historyRequestUrl,
    refreshHistory,
    refreshRecentHistory,
    loadMoreHistory
  } = useWorkbenchHistory(showToast, workspace);
  const {
    library,
    setLibrary,
    libLoading,
    libLoadingMore,
    shelfCat,
    setShelfCat,
    shelfSearch,
    setShelfSearch,
    refreshLibrary,
    loadMoreLibrary
  } = useWorkbenchLibrary(showToast);
  const modes = useMemo(function() {
    if (state && state.options && Array.isArray(state.options.modes) && state.options.modes.length) return state.options.modes;
    return fallbackModes();
  }, [state]);
  const effectiveMode = mode === "edit" && editKind === "style" ? "style" : mode;
  const modeDef = useMemo(function() {
    return findModeDef(modes, effectiveMode);
  }, [modes, effectiveMode]);
  const requirement = requirementEdits[effectiveMode] !== void 0 ? requirementEdits[effectiveMode] : modeDef.requirement || "";
  const activeRefs = useMemo(function() {
    return activeRefsOf(slots, modeDef);
  }, [slots, modeDef]);
  const refCount = activeRefs.length;
  const config = state && state.config;
  const providerId = state && state.providerId || "ark-seedream";
  const providerCfg = config && config.providers && config.providers[providerId] || {};
  const defaults = config && config.defaults || {};
  const providerInfo = state && state.providers && state.providers.find(function(p) {
    return p.id === providerId;
  }) || {};
  const providerCap = providerInfo && providerInfo.capabilities || {};
  const options = state && state.options || {};
  const selectedProject = useMemo(function() {
    return (projects || []).find(function(p) {
      return p.id === projectId;
    }) || null;
  }, [projects, projectId]);
  const maxRefs = Math.max(1, Math.round(Number(options.maxRefs || providerCap.maxRefs) || MAX_REFS));
  const providerLabel = providerInfo.label || "\u5F53\u524D Provider";
  const aspects = Array.isArray(options.aspects) && options.aspects.length ? options.aspects : ASPECTS;
  const aspectLabels = options.aspectLabels || ASPECT_LABELS;
  const resolutions = Array.isArray(options.resolutions) && options.resolutions.length ? options.resolutions : RESOLUTIONS;
  const hasKey = !!providerCfg.hasKey;
  useEffect(function() {
    if (aspects.indexOf(aspect) < 0 && aspects.length) setAspect(aspects[0]);
    if (resolutions.indexOf(resolution) < 0 && resolutions.length) setResolution(resolutions[0]);
    if (options.supportsTransparent === false && transparent) setTransparent(false);
  }, [aspects, resolutions, aspect, resolution, options.supportsTransparent, transparent]);
  const refreshJobs = useCallback(function() {
    return apiGet("/jobs?limit=40").then(function(r) {
      const jobs = r && Array.isArray(r.jobs) ? r.jobs : [];
      setTaskJobs(jobs);
      return jobs;
    }).catch(function() {
      return [];
    });
  }, []);
  useEffect(function() {
    refreshJobs();
    const timer = setInterval(function() {
      if (pageVisible()) refreshJobs();
    }, 4e3);
    return function() {
      clearInterval(timer);
    };
  }, [refreshJobs]);
  useEffect(function() {
    if (!showTasks) return void 0;
    setTaskJobsBusy(true);
    refreshJobs().finally(function() {
      setTaskJobsBusy(false);
    });
    const timer = setInterval(function() {
      refreshJobs();
    }, 1500);
    return function() {
      clearInterval(timer);
    };
  }, [showTasks, refreshJobs]);
  const refreshProjects = useCallback(function() {
    return apiGet("/projects").then(function(r) {
      const items = r && Array.isArray(r.items) ? r.items : [];
      setProjects(items);
      return items;
    }).catch(function() {
      return [];
    });
  }, []);
  const refreshRoles = useCallback(function() {
    return apiGet("/roles?summary=1&limit=200").then(function(r) {
      const items = r && r.roles || [];
      setRoles(items);
      setRolesTotal(Number(r && r.total) || items.length);
      return items;
    }).catch(function(e) {
      showToast("\u8BFB\u53D6\u89D2\u8272\u5E93\u5931\u8D25\uFF1A" + String(e.message || e), "error");
      return [];
    });
  }, [showToast]);
  const applyRoleMutation = useCallback(function(payload) {
    if (!payload) return;
    if (payload.deletedId) {
      setRoles(function(prev) {
        return prev.filter(function(r) {
          return r.id !== payload.deletedId;
        });
      });
      setRolesTotal(function(n) {
        return Math.max(0, n - 1);
      });
      return;
    }
    if (!payload.role) return;
    const summary = roleSummaryOf(payload.role);
    if (!summary) return;
    if (payload.created) setRolesTotal(function(n) {
      return n + 1;
    });
    setRoles(function(prev) {
      const index = prev.findIndex(function(r) {
        return r.id === summary.id;
      });
      if (index < 0) return [summary].concat(prev);
      const next = prev.slice();
      next[index] = Object.assign({}, prev[index], summary);
      return next;
    });
    refreshRecentHistory();
  }, [refreshRecentHistory]);
  const loadAll = useCallback(function() {
    setLoading(true);
    setError("");
    const f = historyFilterRef.current || {};
    const needView = !!(f.query || f.favorite);
    const seq = ++historySeqRef.current;
    if (historyAbortRef.current) {
      try {
        historyAbortRef.current.abort();
      } catch (e) {
      }
    }
    const ctrl = typeof AbortController !== "undefined" ? new AbortController() : null;
    historyAbortRef.current = ctrl;
    const histOpts = ctrl ? { signal: ctrl.signal } : void 0;
    return Promise.all([
      apiGet("/state"),
      apiGet("/library?summary=1&limit=200&offset=0"),
      apiGet("/history?limit=30&offset=0", histOpts),
      apiGet("/roles?summary=1&limit=200"),
      needView ? apiGet(historyRequestUrl(0, 30), histOpts) : Promise.resolve(null),
      apiGet("/templates"),
      apiGet("/projects")
    ]).then(function(arr) {
      const st = arr[0];
      setState(st);
      setDataWarnings(dataWarningsOf(st));
      setTemplates(arr[5] && Array.isArray(arr[5].items) ? arr[5].items : []);
      setProjects(arr[6] && Array.isArray(arr[6].items) ? arr[6].items : []);
      const libPage = arr[1] || {};
      const libItems = libPage.items || [];
      setLibrary({
        categories: libPage.categories || [],
        labels: libPage.labels || {},
        entries: groupLibraryItems(libItems),
        total: Number(libPage.total) || libItems.length,
        loaded: libItems.length
      });
      const base = arr[2] || { items: [], total: 0 };
      if (seq === historySeqRef.current) {
        setHistory(base.items || []);
        const view = arr[4] || base;
        setHistoryView(view.items || []);
        setHistoryTotal(view.total || 0);
        setHistoryMore(!!(view.items && view.items.length === 30 && (view.total || 0) > view.items.length));
      }
      const rolePage = arr[3] || {};
      const roleItems = rolePage.roles || [];
      setRoles(roleItems);
      setRolesTotal(Number(rolePage.total) || roleItems.length);
      if (!initRef.current) {
        initRef.current = true;
        const d = st.config && st.config.defaults || {};
        if (d.aspect) setAspect(d.aspect);
        if (d.resolution) setResolution(d.resolution);
      }
    }).catch(function(e) {
      if (!isAbortError(e)) setError(String(e.message || e));
    }).finally(function() {
      setLoading(false);
    });
  }, [historyRequestUrl]);
  useEffect(function() {
    loadAll();
  }, [loadAll]);
  useEffect(function() {
    let alive = true;
    setContextReady(false);
    contextDraftRevRef.current = 0;
    setDraftChange(null);
    setDraftDiffOpen(false);
    const apply2 = function(ctx) {
      const hasCtx = !!(ctx && typeof ctx === "object" && ctx.updatedAt);
      const stDefaults = state && state.config && state.config.defaults || {};
      const stOptions = state && state.options || {};
      const stPrefs = state && state.preferences || {};
      const availableAspects = Array.isArray(stOptions.aspects) && stOptions.aspects.length ? stOptions.aspects : ASPECTS;
      const availableResolutions = Array.isArray(stOptions.resolutions) && stOptions.resolutions.length ? stOptions.resolutions : RESOLUTIONS;
      const rawMode = hasCtx && typeof ctx.mode === "string" ? ctx.mode : "";
      const legacySheet = rawMode === "sheet";
      const nextMode = legacySheet ? "free" : hasCtx && isSelectableMode(rawMode) ? rawMode : "free";
      const def = findModeDef(modes, nextMode);
      const nextPrompt = hasCtx && typeof ctx.prompt === "string" ? ctx.prompt : def.prompt || "";
      const nextStyle = hasCtx && typeof ctx.style === "string" ? ctx.style : stPrefs.defaultStyle || "";
      const nextAspect = hasCtx && availableAspects.indexOf(ctx.aspect) >= 0 ? ctx.aspect : availableAspects.indexOf(stDefaults.aspect) >= 0 ? stDefaults.aspect : availableAspects[0] || "3:4";
      const nextResolution = hasCtx && availableResolutions.indexOf(ctx.resolution) >= 0 ? ctx.resolution : availableResolutions.indexOf(stDefaults.resolution) >= 0 ? stDefaults.resolution : availableResolutions[0] || "1K";
      const nextCount = hasCtx && Number(ctx.count) > 0 ? Math.max(1, Math.min(4, Number(ctx.count))) : 1;
      const nextTransparent = hasCtx ? ctx.transparent === true : false;
      const nextProjectId = hasCtx && typeof ctx.projectId === "string" ? ctx.projectId : "";
      const nextRequirement = hasCtx && typeof ctx.requirement === "string" && ctx.requirement ? ctx.requirement : legacySheet ? FALLBACK_MODES.sheet.requirement || "" : "";
      const nextRoleIds = hasCtx && Array.isArray(ctx.selectedRoleIds) ? ctx.selectedRoleIds.slice() : [];
      const empty = emptySlots();
      const nextSlots = hasCtx && Array.isArray(ctx.refs) && ctx.refs.length ? slotsFromContextRefs(ctx.refs, { roles, currentSlots: empty, modeDef: def, maxRefs: MAX_REFS }) : empty;
      slotsRef.current = nextSlots;
      setSlots(nextSlots);
      setDrafts({});
      setRequirementEdits(nextRequirement ? { [nextMode]: nextRequirement } : {});
      setEditKind("edit");
      setMode(nextMode);
      setPrompt(nextPrompt);
      setStyle(nextStyle);
      setAspect(nextAspect);
      setResolution(nextResolution);
      setCount(nextCount);
      setTransparent(nextTransparent);
      setProjectId(nextProjectId);
      setActiveShotId("");
      pendingRoleIdsRef.current = nextRoleIds.length ? nextRoleIds : null;
      contextDraftRevRef.current = hasCtx ? Number(ctx.draftRevision) || 0 : 0;
      if (legacySheet) {
        showToast("\u65E7\u7248\u300C\u8BBE\u5B9A\u56FE / \u4E09\u89C6\u56FE\u300D\u6A21\u5F0F\u5DF2\u4E0B\u7EBF\uFF0C\u5DF2\u5207\u6362\u4E3A\u81EA\u7531\u521B\u4F5C\u5E76\u4FDD\u7559\u539F\u63D0\u793A\u8BCD\uFF1B\u89D2\u8272\u4E09\u89C6\u56FE\u8BF7\u5230\u89D2\u8272\u5E93\u751F\u6210\u8F6C\u9762\u677F", "info");
      }
    };
    if (!activeSessionId) {
      apply2(null);
      setContextReady(true);
      return function() {
        alive = false;
      };
    }
    const cached = sessionContextStore.get(activeSessionId);
    if (cached) {
      apply2(cached);
      setContextReady(true);
      return function() {
        alive = false;
      };
    }
    apply2(null);
    if (!state) return function() {
      alive = false;
    };
    apiGet("/context?session=" + encodeURIComponent(activeSessionId)).then(function(r) {
      if (!alive) return;
      const ctx = r && r.context;
      if (ctx && ctx.updatedAt) {
        sessionContextStore.set(activeSessionId, ctx);
        apply2(ctx);
      }
      setContextReady(true);
    }).catch(function() {
      if (alive) setContextReady(true);
    });
    return function() {
      alive = false;
    };
  }, [activeSessionId, state, modes, showToast]);
  useEffect(function() {
    if (!activeSessionId || !contextReady) return void 0;
    let alive = true;
    async function poll() {
      if (!pageVisible()) return;
      try {
        const r = await apiGet("/context?session=" + encodeURIComponent(activeSessionId));
        if (!alive) return;
        const ctx = r && r.context;
        if (!ctx || !ctx.updatedAt) return;
        const rev = Number(ctx.draftRevision) || 0;
        if (rev > (Number(contextDraftRevRef.current) || 0)) {
          if (Array.isArray(ctx.selectedRoleIds) && ctx.selectedRoleIds.length && (!roles || !roles.length)) return;
          contextDraftRevRef.current = rev;
          applyAgentDraft(ctx);
          const stored = sessionContextStore.get(activeSessionId) || {};
          sessionContextStore.set(activeSessionId, Object.assign({}, stored, ctx));
        }
      } catch (e) {
      }
    }
    const timer = setInterval(poll, 1500);
    return function() {
      alive = false;
      clearInterval(timer);
    };
  }, [activeSessionId, contextReady, roles, effectiveMode, maxRefs, aspects, resolutions, showToast]);
  useEffect(function() {
    const list = modeDef && modeDef.slots || [];
    if (list.indexOf(targetSlot) < 0) setTargetSlot(list[0] || "extra");
  }, [modeDef, targetSlot]);
  const composePayload = useMemo(function() {
    return JSON.stringify({
      mode: effectiveMode,
      prompt,
      requirement,
      style,
      projectId,
      aspect,
      refs: activeRefs.map(refPayload)
    });
  }, [effectiveMode, prompt, requirement, style, projectId, aspect, activeRefs]);
  useEffect(function() {
    let alive = true;
    let controller = null;
    setComposeError("");
    const timer = setTimeout(function() {
      controller = typeof AbortController !== "undefined" ? new AbortController() : null;
      setComposeLoading(true);
      apiPost("/compose", JSON.parse(composePayload), controller ? { signal: controller.signal } : void 0).then(function(r) {
        if (alive) setComposition(r);
      }).catch(function(e) {
        if (!alive || e && e.name === "AbortError") return;
        setComposition(null);
        setComposeError(String(e.message || e));
      }).finally(function() {
        if (alive) setComposeLoading(false);
      });
    }, 240);
    return function() {
      alive = false;
      clearTimeout(timer);
      if (controller) {
        try {
          controller.abort();
        } catch (e) {
        }
      }
    };
  }, [composePayload]);
  useEffect(function() {
    rolePlansRef.current = readStoredRolePlans(activeSessionId);
    rolePlanRestoreKeyRef.current = "";
  }, [activeSessionId, contextReady]);
  useEffect(function() {
    if (!contextReady || !roles || !roles.length) return;
    const pending = pendingRoleIdsRef.current;
    if (!pending) return;
    pendingRoleIdsRef.current = null;
    const currentSlots = slotsRef.current || slots;
    const hasRole = SLOT_ORDER.some(function(s) {
      return (currentSlots[s] || []).some(function(x) {
        return x && x.type === "role";
      });
    });
    if (!hasRole) applySelectedRoleIds(pending);
  }, [contextReady, roles, effectiveMode]);
  useEffect(function() {
    if (!contextReady || !state) return;
    if (!roles || !roles.length) return;
    const key = String(activeSessionId || "") + "|" + effectiveMode;
    if (rolePlanRestoreKeyRef.current === key) return;
    const prevSlots = slotsRef.current || slots;
    rolePlanRestoreKeyRef.current = key;
    if (slotsHaveRoleRefs(prevSlots)) return;
    const saved = rolePlansRef.current && rolePlansRef.current[effectiveMode];
    if (!saved || !saved.length) return;
    const next = restoreRolePlan(effectiveMode, { silent: true });
    if (next && slotsHaveRoleRefs(next)) {
      const applied = SLOT_ORDER.reduce(function(n, s) {
        return n + (next[s] || []).filter(function(x) {
          return x && x.type === "role";
        }).length;
      }, 0);
      showToast("\u5DF2\u6062\u590D\u4E0A\u6B21\u89D2\u8272\u53C2\u8003\u65B9\u6848\uFF08" + applied + " \u5F20\uFF09", "info");
    }
  }, [contextReady, state, roles, effectiveMode, activeSessionId, modes, maxRefs, showToast]);
  useEffect(function() {
    if (!contextReady) return void 0;
    if (workspace !== "create" && workspace !== "assets") return void 0;
    const timer = setTimeout(function() {
      if (workspace === "assets") {
        syncWorkbenchContext({ workspace: "assets", baseDraftRevision: Number(contextDraftRevRef.current) || 0 }, activeSessionId);
        return;
      }
      const latest = history && history[0];
      const selectedRoleIds = [];
      SLOT_ORDER.forEach(function(s) {
        (slots[s] || []).forEach(function(r) {
          if (r && r.type === "role" && r.roleId && selectedRoleIds.indexOf(r.roleId) < 0) selectedRoleIds.push(r.roleId);
        });
      });
      syncWorkbenchContext({
        workspace: "create",
        baseDraftRevision: Number(contextDraftRevRef.current) || 0,
        mode: effectiveMode,
        prompt,
        requirement,
        style,
        projectId,
        aspect,
        resolution,
        count,
        transparent,
        selectedRoleIds,
        refs: activeRefs.map(function(r) {
          return {
            uid: r.uid || "",
            type: r.type,
            role: r.role,
            label: r.label || r.name || "",
            description: r.description || "",
            name: r.name || "",
            category: r.category || "",
            id: r.id || "",
            file: r.file || "",
            tmpId: r.tmpId || "",
            index: Number(r.index) || 0,
            historyId: r.historyId || "",
            roleId: r.roleId || "",
            refId: r.refId || "",
            refRole: r.refRole || "",
            roleName: r.roleName || "",
            primary: r.primary === true,
            roleMain: typeof r.roleMain === "boolean" ? r.roleMain : void 0
          };
        }),
        recentResult: latest ? { id: latest.id, prompt: latest.prompt || "", model: latest.model || "", files: latest.files || [] } : null
      }, activeSessionId);
    }, 350);
    return function() {
      clearTimeout(timer);
    };
  }, [workspace, effectiveMode, prompt, requirement, style, projectId, aspect, resolution, count, transparent, slots, activeRefs, history, activeSessionId, contextReady]);
  const updateRequirement = useStableCallback(function(value) {
    setRequirementEdits(function(prev) {
      return Object.assign({}, prev, { [effectiveMode]: value });
    });
  });
  const resetRequirement = useStableCallback(function() {
    setRequirementEdits(function(prev) {
      if (!Object.prototype.hasOwnProperty.call(prev, effectiveMode)) return prev;
      const next = Object.assign({}, prev);
      delete next[effectiveMode];
      return next;
    });
  });
  const roleSlots = createWorkbenchRoleSlots({ activeSessionId, aspects, drafts, editKind, effectiveMode, findModeDef, maxRefs, mode, modeDef, modes, prompt, resolutions, rolePlansRef, roles, setAspect, setCount, setDraftChange, setDrafts, setEditKind, setMode, setProjectId, setPrompt, setRequirementEdits, setResolution, setSlots, setStyle, setTargetSlot, setTransparent, showToast, slots, slotsRef, targetSlot });
  const { restoreRolePlan, saveRolePlanForMode, commitRoleSlots, applySelectedRoleIds, applyAgentDraft, prepareRoleSlotsForMode, switchMode, switchEditKind, addRef, removeRef, roleRefsForSlots, roleSlotOf, roleAssociated, countRefsInSlots, toggleRoleRef, applyRoleSelection, setPrimaryRole, removeRole, selectRoleForMode } = roleSlots;
  async function undoAgentDraft() {
    if (!activeSessionId || draftUndoBusy) return;
    setDraftUndoBusy(true);
    try {
      const r = await apiPost("/context/undo", { sessionId: activeSessionId });
      const ctx = r && r.context;
      if (!ctx) throw new Error("\u63A5\u53E3\u6CA1\u6709\u8FD4\u56DE\u8349\u7A3F\u4E0A\u4E0B\u6587");
      contextDraftRevRef.current = Number(ctx.draftRevision) || 0;
      sessionContextStore.set(activeSessionId, Object.assign({}, sessionContextStore.get(activeSessionId) || {}, ctx));
      applyAgentDraft(ctx, { silent: true });
      setDraftChange(ctx.draftChange || null);
      showToast("\u5DF2\u64A4\u9500\u4E0A\u4E00\u6B21 Agent \u8349\u7A3F\u4FEE\u6539", "success");
    } catch (e) {
      showToast("\u64A4\u9500\u5931\u8D25\uFF1A" + String(e && e.message || e), "error");
    } finally {
      setDraftUndoBusy(false);
    }
  }
  const createActions = createWorkbenchCreateActions({ activeRefs, activeSessionId, addRef, aspect, composition, count, defaults, effectiveMode, genConfirm, job, openConversation, projectId, prompt, requirement, resolution, setJob, setUploading, setWorkspace, showToast, slots, style, targetSlot, transparent });
  const { pickHistoryEntry, markLibraryUsed, pickEntry, useLibraryEntry, pickGallery, startFillChat, fillCurrentToChat, fillRecordToChat, uploadFiles, generate, cancel } = createActions;
  useEffect(function() {
    const saved = readStoredJob(sessionJobKey(ACTIVE_CREATE_JOB_KEY, activeSessionId));
    if (saved && saved.jobId) {
      const restored = { id: saved.jobId, status: "running", stage: "\u6062\u590D\u8FDB\u5EA6\u2026", items: [], count: saved.count || 1 };
      setJob(restored);
      taskStore.set("create", { id: saved.jobId, status: "running", stage: "\u6062\u590D\u8FDB\u5EA6\u2026", count: saved.count || 1, sessionId: activeSessionId });
    } else {
      setJob(null);
    }
    const savedRole = readStoredJob(sessionJobKey(ACTIVE_ROLE_JOB_KEY, activeSessionId));
    if (savedRole && savedRole.jobId) {
      taskStore.set("role", {
        id: savedRole.jobId,
        kind: savedRole.kind,
        roleId: savedRole.roleId || "",
        status: "running",
        stage: "\u89D2\u8272\u4EFB\u52A1\u8FDB\u884C\u4E2D\u2026"
      });
    } else {
      taskStore.set("role", null);
    }
  }, [activeSessionId]);
  useEffect(function() {
    if (!job || !job.id || job.status !== "running") return;
    let alive = true;
    let timer = null;
    let failures = 0;
    async function tick() {
      let j;
      try {
        j = await apiGet("/job?id=" + encodeURIComponent(job.id));
        failures = 0;
      } catch (e) {
        if (!alive || isAbortError(e)) return false;
        failures++;
        if (e && e.status === 404) {
          writeStoredJob(sessionJobKey(ACTIVE_CREATE_JOB_KEY, activeSessionId), null);
          taskStore.set("create", null);
          setJob(null);
          refreshHistory();
          const f = historyFilterRef.current || {};
          if (f.query || f.favorite) refreshRecentHistory();
          showToast("\u4EFB\u52A1\u4E0D\u5B58\u5728\uFF08\u53EF\u80FD\u5DF2\u8FC7\u671F\uFF09", "error");
          return false;
        }
        if (failures >= 5) {
          taskStore.set("create", null);
          setJob(function(prev) {
            return prev ? Object.assign({}, prev, { stage: "\u67E5\u8BE2\u4EFB\u52A1\u72B6\u6001\u5931\u8D25\uFF0C\u8BF7\u7A0D\u540E\u5237\u65B0" }) : prev;
          });
          showToast("\u67E5\u8BE2\u4EFB\u52A1\u5931\u8D25\uFF1A" + String(e.message || e), "error");
          return false;
        }
        return true;
      }
      if (!alive) return false;
      setJob(j);
      taskStore.set("create", { id: j.id, status: j.status, stage: j.stage || "", count: j.count, sessionId: j.sessionId || activeSessionId });
      if (j.status !== "running") {
        writeStoredJob(sessionJobKey(ACTIVE_CREATE_JOB_KEY, activeSessionId), null);
        taskStore.set("create", null);
        refreshHistory();
        refreshBudget();
        const f = historyFilterRef.current || {};
        if (f.query || f.favorite) refreshRecentHistory();
        if (j.status === "done" && activeShotId && projectId) {
          const hit = Array.isArray(j.items) ? j.items.find(function(it) {
            return it && it.historyId;
          }) : null;
          const hid = hit && hit.historyId ? String(hit.historyId) : "";
          if (hid) {
            apiPut("/projects/" + encodeURIComponent(projectId) + "/shots/" + encodeURIComponent(activeShotId), { historyId: hid, status: "done" }).then(function(r) {
              if (r && r.project) {
                setProjects(function(prev) {
                  return prev.map(function(p) {
                    return p.id === r.project.id ? r.project : p;
                  });
                });
                showToast("\u751F\u6210\u7ED3\u679C\u5DF2\u56DE\u586B\u5230\u5206\u955C\u955C\u5934", "success");
              }
            }).catch(function() {
            });
          }
          setActiveShotId("");
        }
        if (j.status === "done") {
          const failedCount = Number(j.failed) || 0;
          const cancelledCount = Number(j.cancelled) || 0;
          if (failedCount > 0) showToast("\u751F\u6210\u5B8C\u6210\uFF0C" + failedCount + " \u5F20\u5931\u8D25\uFF1A" + (j.error || ""), "info");
          else if (cancelledCount > 0) showToast("\u751F\u6210\u5B8C\u6210\uFF0C" + cancelledCount + " \u5F20\u5DF2\u53D6\u6D88", "info");
          else showToast("\u751F\u6210\u5B8C\u6210", "success");
        } else if (j.status === "cancelled") showToast("\u4EFB\u52A1\u5DF2\u53D6\u6D88", "info");
        else showToast(j.error || "\u751F\u6210\u5931\u8D25", "error");
        return false;
      }
      return true;
    }
    async function loop() {
      if (!alive) return;
      const cont = await tick();
      if (!alive || !cont) return;
      const delay = failures > 0 ? Math.min(5e3, 700 * Math.pow(2, failures - 1)) : 700;
      timer = setTimeout(loop, delay);
    }
    loop();
    return function() {
      alive = false;
      clearTimeout(timer);
    };
  }, [job && job.id, job && job.status, refreshHistory, refreshRecentHistory, showToast, activeSessionId, activeShotId, projectId]);
  const historyActions = createWorkbenchHistoryActions({ activeSessionId, aspects, drafts, editKind, effectiveMode, findModeDef, genConfirm, historyFavOnly, job, mode, modes, options, prompt, refreshHistory, resolutions, setAspect, setDrafts, setEditKind, setHistory, setHistoryView, setJob, setMode, setPrompt, setRequirementEdits, setResolution, setSlots, setStyle, setTargetSlot, setTransparent, setWorkspace, showToast });
  const { reuseRecord, toggleHistoryFavorite, deleteHistoryRecord, reuseParams, retryHistoryRecord } = historyActions;
  const reviewActions = createWorkbenchReview({ effectiveMode, projectId, prompt, refAnalyzeState, refreshHistory, refreshLibrary, setHistory, setHistoryView, setPrompt, setRefAnalyzeState, setRefBatchState, setReviewBatchState, setReviewState, setStyle, setTargetSlot, setWorkspace, showToast, switchMode });
  const { patchHistoryRecord, runImageReview, openImageReview, runBatchReview, applyReviewPrompt, sourceOfRef, runReferenceAnalyze, runBatchReferenceAnalyze, applyRefAnalysisPrompt, applyRefAnalysisSettings, saveRefAnalysisAsset } = reviewActions;
  const projectActions = createWorkbenchProjects({ aspects, editKind, effectiveMode, projectId, resolutions, setActiveShotId, setAspect, setProjectId, setProjects, setPrompt, setRequirementEdits, setResolution, setStyle, setWorkspace, showToast, switchMode });
  const { selectProject, handleProjectsChanged, handleProjectDeleted, applyProjectShot } = projectActions;
  const miscActions = createWorkbenchMiscActions({ applyRoleMutation, baselineBusyRef, compareA, countRefsInSlots, drafts, effectiveMode, findModeDef, loadAll, maxRefs, mode, modes, prompt, refreshLibrary, roleAssociated, roleRefsForSlots, saveRolePlanForMode, setCompareA, setCompareB, setDrafts, setEditKind, setMode, setPrompt, setRoleRefTarget, setSlots, setState, setStyle, setTargetSlot, setWorkspace, showToast, slots, slotsRef });
  const { onSavedConfig, onStorageSaved, useRoleInCreate, downloadHistoryRecord, compareHistoryRecord, closeCompare, handleAssetSaved, handleRoleRefSaved, adoptHistoryBaseline, setHistoryAsBaseline } = miscActions;
  const templateActions = createWorkbenchTemplates({ aspect, aspects, effectiveMode, prompt, resolution, resolutions, setAspect, setDrafts, setEditKind, setMode, setPrompt, setResolution, setStyle, setTemplateDraft, setTemplates, setWorkspace, showToast, style });
  const { applyTemplate, openSaveTemplate, saveTemplateDraft, toggleTemplateFavorite, deleteTemplate } = templateActions;
  async function adoptRoleVersionBaseline(roleId, version) {
    const res = await apiPost("/roles/" + encodeURIComponent(roleId) + "/versions/" + encodeURIComponent(version) + "/baseline", {});
    if (res && res.role) {
      applyRoleMutation({ role: res.role });
      showToast("\u5DF2\u5C06\u7248\u672C " + version + " \u7684\u53C2\u8003\u56FE\u8BBE\u4E3A\u89D2\u8272\u57FA\u51C6", "success");
    }
    return res;
  }
  async function cancelTaskJob(job2) {
    if (!job2 || !job2.id || taskCancelBusy) return;
    setTaskCancelBusy(job2.id);
    try {
      const r = await apiPost("/job/cancel", { id: job2.id });
      if (r && r.ok) showToast("\u5DF2\u8BF7\u6C42\u53D6\u6D88\u4EFB\u52A1", "info");
      else showToast("\u4EFB\u52A1\u5DF2\u7ED3\u675F\u6216\u65E0\u6CD5\u53D6\u6D88", "info");
      const savedRole = readStoredJob(sessionJobKey(ACTIVE_ROLE_JOB_KEY, activeSessionId));
      if (savedRole && savedRole.jobId === job2.id) {
        writeStoredJob(sessionJobKey(ACTIVE_ROLE_JOB_KEY, activeSessionId), null);
        taskStore.set("role", null);
      }
      refreshJobs();
    } catch (e) {
      showToast("\u53D6\u6D88\u5931\u8D25\uFF1A" + String(e && e.message || e), "error");
    } finally {
      setTaskCancelBusy("");
    }
  }
  function openJobWorkspace(job2) {
    if (job2 && job2.kind === "asset-extract") {
      if (workspace === "assets") stableRefreshAssetLists();
      setWorkspace("assets");
      return;
    }
    const isRole = !!(job2 && (job2.kind === "role-generate" || job2.kind === "role-consistency" || job2.kind === "role"));
    setWorkspace(isRole ? "role" : "create");
    if (!isRole) {
      const item = job2 && Array.isArray(job2.items) ? job2.items.find(function(it) {
        return it && it.historyId;
      }) : null;
      if (item && item.historyId) setLightbox({ path: historyImagePath(item.historyId, 0), caption: job2.prompt || job2.apiPrompt || "" });
    }
  }
  const stableDownloadHistory = useStableCallback(downloadHistoryRecord);
  const stableViewPrompt = useStableCallback(function(record) {
    setPromptViewRecord(record || null);
  });
  const stableOpenSaveAsset = useStableCallback(function(record) {
    setAssetSaveTarget(record);
  });
  const stableOpenRoleRef = useStableCallback(function(record) {
    setRoleRefTarget({ record, mode: "ref" });
  });
  const stableSetHistoryBaseline = useStableCallback(function(record) {
    setHistoryAsBaseline(record);
  });
  const stableCompareHistory = useStableCallback(compareHistoryRecord);
  const stableApplyTemplate = useStableCallback(applyTemplate);
  const stableOpenSaveTemplate = useStableCallback(openSaveTemplate);
  const stableToggleTemplateFavorite = useStableCallback(toggleTemplateFavorite);
  const stableDeleteTemplate = useStableCallback(deleteTemplate);
  const stableCancelTaskJob = useStableCallback(cancelTaskJob);
  const stablePickEntry = useStableCallback(pickEntry);
  const stableUseLibraryEntry = useStableCallback(useLibraryEntry);
  const stableManageLibrary = useStableCallback(function() {
    setWorkspace("assets");
  });
  const stableSelectRoleForMode = useStableCallback(selectRoleForMode);
  const stableToggleRoleRef = useStableCallback(toggleRoleRef);
  const stableApplyRoleSelection = useStableCallback(applyRoleSelection);
  const stableSetPrimaryRole = useStableCallback(setPrimaryRole);
  const stableRemoveRole = useStableCallback(removeRole);
  const stableRestoreRolePlan = useStableCallback(function() {
    return restoreRolePlan(effectiveMode);
  });
  const stablePickHistoryEntry = useStableCallback(pickHistoryEntry);
  const stablePickGallery = useStableCallback(pickGallery);
  const stableUploadFiles = useStableCallback(uploadFiles);
  const stableRemoveRef = useStableCallback(removeRef);
  const stableGenerate = useStableCallback(generate);
  const stableCancel = useStableCallback(cancel);
  const stableFillCurrentToChat = useStableCallback(fillCurrentToChat);
  const stableFillRecordToChat = useStableCallback(fillRecordToChat);
  const stableReuseRecord = useStableCallback(reuseRecord);
  const stableToggleFavorite = useStableCallback(toggleHistoryFavorite);
  const stableDeleteHistory = useStableCallback(deleteHistoryRecord);
  const stableReuseParams = useStableCallback(reuseParams);
  const stableRetryHistory = useStableCallback(retryHistoryRecord);
  const stableRetrySuggestion = useStableCallback(function(record, prompt2) {
    return retryHistoryRecord(record, prompt2);
  });
  const stableUndoAgentDraft = useStableCallback(undoAgentDraft);
  const stableOpenPreferences = useStableCallback(function() {
    setShowPreferences(true);
  });
  const stableOpenSearch = useStableCallback(function() {
    setShowSearch(true);
  });
  const stableOpenBudget = useStableCallback(function() {
    setShowBudget(true);
  });
  const stableSearchHistoryRef = useStableCallback(function(record) {
    pickHistoryEntry(record, 0);
    setWorkspace("create");
  });
  const stableSearchPickEntry = useStableCallback(function(entry) {
    useLibraryEntry(entry);
  });
  const stableSearchUseRole = useStableCallback(function(role) {
    useRoleInCreate(role);
  });
  const stableSearchApplyShot = useStableCallback(function(project, shot) {
    applyProjectShot(project, shot);
  });
  const stableAdoptVersion = useStableCallback(adoptRoleVersionBaseline);
  const stableOnSavedConfig = useStableCallback(onSavedConfig);
  const stableOnStorageSaved = useStableCallback(onStorageSaved);
  const stableSwitchEditKind = useStableCallback(switchEditKind);
  function buildAssistRefs() {
    return activeRefs.map(function(r) {
      let name2 = r.name || r.label || "";
      let description = r.description || "";
      if (r.type === "role") {
        const role = (roles || []).find(function(x) {
          return x && x.id === r.roleId;
        });
        if (role) {
          const refHint = r.label || r.refRole || "";
          name2 = (role.name || name2) + (refHint ? " \xB7 " + refHint : "");
          const parts = [];
          if (role.appearance) parts.push(role.appearance);
          if (role.face) parts.push("\u4E94\u5B98\uFF1A" + role.face);
          if (role.hair) parts.push("\u53D1\u578B\uFF1A" + role.hair);
          if (role.defaultOutfit) parts.push("\u9ED8\u8BA4\u670D\u9970\uFF1A" + role.defaultOutfit);
          if (parts.length) description = parts.join("\uFF1B");
        }
      }
      return {
        type: r.type || "upload",
        role: r.role || "extra",
        slotLabel: slotLabel(r.role),
        name: name2,
        description
      };
    });
  }
  function latestResultPrompt() {
    const latest = history && history[0];
    return latest ? String(latest.prompt || "").slice(0, 400) : "";
  }
  const stableAnalyzeRef = useStableCallback(function(_slot, ref) {
    runReferenceAnalyze(ref);
  });
  const stableAnalyzeRefs = useStableCallback(function(refs) {
    return runBatchReferenceAnalyze(refs);
  });
  const stableAnalyzeReference = useStableCallback(function(ref) {
    runReferenceAnalyze(ref);
  });
  const stableOpenReview = useStableCallback(function(record) {
    openImageReview(record);
  });
  const stableBatchReview = useStableCallback(function(records, force) {
    return runBatchReview(records, force);
  });
  const stableCloseBatchReview = useStableCallback(function() {
    setReviewBatchState(null);
  });
  const stableSelectProject = useStableCallback(function(id) {
    selectProject(id);
  });
  const stableOpenProjectModal = useStableCallback(function() {
    setShowProjectModal(true);
  });
  const stableApplyProjectShot = useStableCallback(function(project, shot) {
    applyProjectShot(project, shot);
  });
  const stableAssistPrompt = useStableCallback(function(iteration, goal) {
    return apiPost("/prompt/assist", {
      mode: effectiveMode,
      prompt,
      requirement,
      style,
      projectId,
      aspect,
      resolution,
      recentResult: latestResultPrompt(),
      refs: buildAssistRefs(),
      iteration: iteration || 0,
      goal: goal || ""
    });
  });
  const stableCreativeChat = useStableCallback(function(messages) {
    return apiPost("/creative/chat", {
      mode: effectiveMode,
      prompt,
      requirement,
      style,
      projectId,
      aspect,
      resolution,
      recentResult: latestResultPrompt(),
      refs: buildAssistRefs(),
      messages: Array.isArray(messages) ? messages : []
    });
  });
  const stableOnShelfError = useStableCallback(function(message) {
    showToast(message, "error");
  });
  const stableOnOpenImage = useStableCallback(function(path, caption, ref) {
    setLightbox({ path, caption, ref: ref || null });
  });
  const stableCloseConfig = useStableCallback(function() {
    setShowConfig(false);
  });
  const stableOnRoleCreated = useStableCallback(function() {
    refreshRoles();
  });
  const stableOnRoleMutation = useStableCallback(applyRoleMutation);
  const stableRefreshAssetLists = useStableCallback(function() {
    const f = historyFilterRef.current || {};
    const tasks = [refreshHistory(), refreshLibrary()];
    if (f.query || f.favorite) tasks.push(refreshRecentHistory());
    return Promise.all(tasks);
  });
  useEffect(function() {
    if (!state) return void 0;
    function applyIntent() {
      const intent = mainWorkbenchIntent.take();
      if (!intent) return;
      if (intent.action === "modify") reuseRecord(intent.record);
      else if (intent.action === "reuse") reuseParams(intent.record);
    }
    mainWorkbenchIntent.listeners.add(applyIntent);
    applyIntent();
    return function() {
      mainWorkbenchIntent.listeners.delete(applyIntent);
    };
  }, [state]);
  const busy = !!(job && (job.status === "running" || job.status === "submitting"));
  const runningJobCount = taskJobs.filter(function(j) {
    return j && j.status === "running";
  }).length;
  const visibleCreateTask = activeTasks.create && (!activeSessionId || !activeTasks.create.sessionId || activeTasks.create.sessionId === activeSessionId) ? activeTasks.create : null;
  const modeLabel = modeDef.label || "\u56FE\u7247\u521B\u4F5C";
  const simpleMode = mode !== "free";
  const shelfVisible = !simpleMode || (modeDef.slots || []).some(function(s) {
    return s !== "base" && s !== "extra" && s !== "character";
  });
  return h("div", { className: "iwb-root" }, [
    renderWorkbenchTopbar({ activeTasks, budgetInfo, hasKey, loadAll, onOpenBudget: stableOpenBudget, onOpenSearch: stableOpenSearch, providerCfg, providerLabel, runningJobCount, setShowConfig, setShowTasks, setWorkspace, showToast, visibleCreateTask, workspace }),
    dataWarnings.length ? h("div", { key: "data-warnings", className: "iwb-error-banner" }, dataWarnings.join("\uFF1B")) : null,
    draftChange ? h("div", { key: "agent-draft-banner", className: "iwb-agent-draft-banner" }, [
      h(Icon, { key: "i", name: "sparkles", size: 14 }),
      h("span", { key: "t", className: "iwb-agent-draft-text" }, (draftChange.kind === "undo" ? "\u5DF2\u64A4\u9500 Agent \u8349\u7A3F\u4FEE\u6539\uFF1A" : "DSH Agent \u5DF2\u4FEE\u6539\u8349\u7A3F\uFF1A") + (draftChange.summary || "\u8349\u7A3F\u5DF2\u66F4\u65B0")),
      draftChange.conflicts && draftChange.conflicts.length ? h("span", { key: "c", className: "iwb-pill lock" }, draftChange.conflicts.length + " \u6761\u51B2\u7A81\u63D0\u793A") : null,
      h("button", { key: "v", type: "button", className: "iwb-btn tiny", onClick: function() {
        setDraftDiffOpen(true);
      } }, "\u67E5\u770B\u5DEE\u5F02"),
      draftChange.undoAvailable !== false ? h("button", {
        key: "u",
        type: "button",
        className: "iwb-btn tiny",
        disabled: draftUndoBusy,
        onClick: stableUndoAgentDraft
      }, draftUndoBusy ? "\u64A4\u9500\u4E2D\u2026" : draftChange.kind === "undo" ? "\u7EE7\u7EED\u64A4\u9500" : "\u64A4\u9500") : null,
      h("button", { key: "x", type: "button", className: "iwb-icon-btn tiny", "aria-label": "\u5173\u95ED\u8349\u7A3F\u53D8\u66F4\u63D0\u793A", onClick: function() {
        setDraftChange(null);
      } }, h(Icon, { name: "x", size: 12 }))
    ]) : null,
    workspace === "create" ? renderCreateWorkspace({ MemoPromptPanel, MemoResultsPanel, MemoShelf, MemoSlotGrid, aspect, aspectLabels, aspects, busy, compareA, composeError, composeLoading, composition, config, count, editKind, effectiveMode, error, history, historyFavOnly, historyLoading, historyLoadingMore, historyMore, historyQuery, historyTotal, historyView, job, libLoading, libLoadingMore, library, loadAll, loadMoreHistory, loadMoreLibrary, loading, maxRefs, mode, modeDef, modeLabel, modes, options, projects, prompt, providerCap, providerLabel, refCount, refreshHistory, requirement, resetRequirement, resolution, resolutions, rolePlansRef, roles, selectedProject, setAspect, setCount, setHistoryFavOnly, setHistoryQuery, setPrompt, setResolution, setShelfCat, setShelfSearch, setStyle, setTargetSlot, setTransparent, shelfCat, shelfSearch, shelfVisible, showToast, simpleMode, slots, stableAnalyzeRef, stableAnalyzeRefs, stableAnalyzeReference, stableApplyRoleSelection, stableBatchReview, stableApplyTemplate, stableOpenPreferences, stableAssistPrompt, stableCancel, stableCompareHistory, stableCreativeChat, stableDeleteHistory, stableDeleteTemplate, stableDownloadHistory, stableFillCurrentToChat, stableFillRecordToChat, stableGenerate, stableManageLibrary, stableOnOpenImage, stableOnShelfError, stableOpenProjectModal, stableOpenReview, stableOpenRoleRef, stableOpenSaveAsset, stableOpenSaveTemplate, stablePickEntry, stablePickGallery, stablePickHistoryEntry, stableRemoveRef, stableRemoveRole, stableRestoreRolePlan, stableRetryHistory, stableReuseParams, stableReuseRecord, stableSelectProject, stableSelectRoleForMode, stableSetHistoryBaseline, stableSetPrimaryRole, stableSwitchEditKind, stableToggleFavorite, stableToggleRoleRef, stableToggleTemplateFavorite, stableUploadFiles, stableViewPrompt, state, style, switchMode, targetSlot, templates, transparent, updateRequirement, uploading }) : workspace === "assets" ? h(React.Fragment, { key: "asset-workspace" }, [
      error ? h("div", { key: "error", className: "iwb-error-banner" }, [
        h("span", { key: "t" }, "\u52A0\u8F7D\u5931\u8D25\uFF1A" + error),
        h("button", { key: "b", type: "button", className: "iwb-btn small", onClick: loadAll }, "\u91CD\u8BD5")
      ]) : null,
      h(AssetLibraryWorkspace, {
        key: "library",
        history,
        toast: showToast,
        onChanged: stableRefreshAssetLists,
        onUseEntry: stableUseLibraryEntry,
        onRoleCreated: stableOnRoleCreated,
        onOpenImage: stableOnOpenImage,
        onAnalyzeReference: stableAnalyzeReference
      })
    ]) : h(React.Fragment, { key: "role-workspace" }, [
      error ? h("div", { key: "error", className: "iwb-error-banner" }, [
        h("span", { key: "t" }, "\u52A0\u8F7D\u5931\u8D25\uFF1A" + error),
        h("button", { key: "b", type: "button", className: "iwb-btn small", onClick: loadAll }, "\u91CD\u8BD5")
      ]) : null,
      h(RoleWorkspace, {
        key: "roles",
        roles,
        rolesTotal,
        onRoleMutation: stableOnRoleMutation,
        providerLabel,
        library,
        rolePrompts: options.rolePrompts || null,
        roleAssist: options.roleAssist || null,
        onUseRole: useRoleInCreate,
        onOpenImage: function(path, caption) {
          setLightbox({ path, caption });
        },
        onAnalyzeReference: stableAnalyzeReference,
        toast: showToast
      })
    ]),
    ...renderWorkbenchModals({ MemoConfigModal, applyRefAnalysisPrompt, applyRefAnalysisSettings, applyReviewPrompt, assetSaveTarget, closeCompare, compareA, compareB, genConfirm, handleAssetSaved, handleProjectDeleted, handleProjectsChanged, handleRoleRefSaved, lightbox, lightboxRef, openJobWorkspace, projectId, projects, promptViewRecord, refAnalyzeState, refBatchState, setRefBatchState, refreshJobs, refreshProjects, reviewState, reviewBatchState, roleRefTarget, roles, runImageReview, runReferenceAnalyze, saveRefAnalysisAsset, saveTemplateDraft, selectProject, sessionId: activeSessionId, setAssetSaveTarget, setLightbox, setPromptViewRecord, setRefAnalyzeState, setReviewState, setRoleRefTarget, setShowProjectModal, setShowTasks, setTemplateDraft, showConfig, showProjectModal, showTasks, showToast, stableAnalyzeReference, stableAnalyzeRefs, stableRetrySuggestion, stableApplyProjectShot, stableBatchReview, stableCancelTaskJob, stableCloseBatchReview, stableCloseConfig, stableOnSavedConfig, stableOnStorageSaved, taskCancelBusy, taskJobs, taskJobsBusy, templateDraft, toast }),
    draftDiffOpen && draftChange ? h(DraftDiffModal, {
      key: "draft-diff",
      change: draftChange,
      busy: draftUndoBusy,
      onUndo: draftChange.undoAvailable !== false ? stableUndoAgentDraft : null,
      onClose: function() {
        setDraftDiffOpen(false);
      }
    }) : null,
    showPreferences ? h(PreferencesModal, {
      key: "preferences",
      open: true,
      toast: showToast,
      suggestedStyle: style || "",
      onClose: function() {
        setShowPreferences(false);
      }
    }) : null,
    showBudget ? h(BudgetModal, {
      key: "budget",
      open: true,
      sessionId: activeSessionId,
      projectId,
      toast: showToast,
      onSaved: refreshBudget,
      onClose: function() {
        setShowBudget(false);
        refreshBudget();
      }
    }) : null,
    h(GlobalSearchModal, {
      key: "global-search",
      open: showSearch,
      sessionId: activeSessionId,
      projectId,
      toast: showToast,
      onClose: function() {
        setShowSearch(false);
      },
      onReuseParams: stableReuseParams,
      onUseHistoryRef: stableSearchHistoryRef,
      onSetBaseline: setHistoryAsBaseline,
      onPickEntry: stableSearchPickEntry,
      onUseRole: stableSearchUseRole,
      onAdoptVersion: stableAdoptVersion,
      onApplyShot: stableSearchApplyShot
    })
  ]);
}

// src/client/index.js
var client = {
  name: "image-workbench",
  inject: ["slots", "sidebarRightTabs", "sidebarRight"],
  apply: function(ctx) {
    composerState.ctx = ctx;
    ctx.effect(injectStyles, "dsh-image-workbench: styles");
    registerWorkbenchResource(ctx);
    ctx.effect(function() {
      const timer = setInterval(function() {
        const pending = composerState.pending;
        if (!pending || composerState.busy) return;
        if (Date.now() - pending.at > 9e3) {
          composerState.pending = null;
          globalToast("\u6CA1\u6709\u627E\u5230\u5BF9\u8BDD\u8F93\u5165\u6846\uFF1A\u8BF7\u5148\u6253\u5F00\u6216\u65B0\u5EFA\u4E00\u4E2A\u4F1A\u8BDD", "error");
          return;
        }
        composerState.busy = true;
        performPendingFill(pending).then(function(result) {
          composerState.pending = null;
          if (result && result.formal) globalToast("\u5DF2\u901A\u8FC7 DSH \u539F\u751F\u8349\u6848\u63A5\u53E3\u5E26\u5165\u5BF9\u8BDD\uFF0C\u68C0\u67E5\u540E\u53D1\u9001", "success");
          else globalToast("\u5DF2\u5E26\u5165\u5BF9\u8BDD\u6846\uFF0C\u68C0\u67E5\u540E\u53D1\u9001", "success");
        }).catch(function(e) {
          composerState.pending = null;
          globalToast("\u586B\u5165\u5931\u8D25\uFF1A" + String(e && e.message || e), "error");
        }).finally(function() {
          composerState.busy = false;
        });
      }, 180);
      return function() {
        clearInterval(timer);
      };
    }, "dsh-image-workbench: composer fill");
    ctx.effect(function() {
      if (!ctx.sidebarRightTabs || typeof ctx.sidebarRightTabs.register !== "function") return void 0;
      return ctx.sidebarRightTabs.register({
        id: IMAGE_WORKBENCH_TAB_ID,
        kind: IMAGE_WORKBENCH_TAB_KIND,
        keepMounted: true,
        title: function() {
          return "\u56FE\u7247\u5DE5\u4F5C\u53F0";
        },
        guide: [{
          id: "image-workbench",
          order: 30,
          title: function() {
            return "\u56FE\u7247\u5DE5\u4F5C\u53F0";
          },
          description: function() {
            return "\u8FB9\u804A\u8FB9\u770B\u751F\u6210\u7ED3\u679C\uFF0C\u5FEB\u901F\u521B\u4F5C\u56FE\u7247";
          },
          icon: SidebarIcon
        }]
      });
    }, "image-workbench: rightbar tab type");
    ctx.slots.inject("sidebar.right.pane.tab", function() {
      return ctx.slots.register({
        name: "sidebar.right.pane.tab",
        key: IMAGE_WORKBENCH_TAB_ID
      }, RightbarWorkbench);
    });
    ctx.slots.inject("conversation.composer.dock", function() {
      return ctx.slots.register({
        name: "conversation.composer.dock",
        id: "image-workbench-session-bridge",
        order: 90
      }, SessionWorkbenchBridge);
    });
    ctx.slots.inject("sidebar.panellist", function() {
      return ctx.slots.register({
        name: "sidebar.panellist",
        id: "image-workbench",
        order: 24,
        label: function() {
          return "\u56FE\u7247\u5DE5\u4F5C\u53F0";
        }
      }, SidebarIcon);
    });
    try {
      ctx.slots.inject("settings.section", function() {
        return ctx.slots.register({
          name: "settings.section",
          id: "image-workbench",
          order: 70,
          label: function() {
            return "\u56FE\u7247\u5DE5\u4F5C\u53F0";
          }
        }, ImageWorkbenchSettings);
      });
    } catch (e) {
      try {
        console.warn("[dsh-image-workbench] \u8BBE\u7F6E\u9875\u6CE8\u518C\u5931\u8D25\uFF1A", e);
      } catch (x) {
      }
    }
    ctx.slots.inject("main", function() {
      return ctx.slots.register({
        name: "main",
        key: "image-workbench"
      }, function() {
        return h(WorkbenchPanel, {
          openConversation: function() {
            try {
              const layout = (typeof ctx.get === "function" ? ctx.get("layout") : null) || ctx.layout;
              if (!layout || typeof layout.selectPanel !== "function") throw new Error("layout \u670D\u52A1\u4E0D\u53EF\u7528");
              layout.selectPanel(null);
            } catch (e) {
              composerState.pending = null;
              globalToast("\u65E0\u6CD5\u5207\u6362\u5230\u5BF9\u8BDD\u9762\u677F\uFF1A" + String(e && e.message || e), "error");
            }
          }
        });
      });
    });
    try {
      ctx.slots.inject("tool.call.toolview", function() {
        const disposers = [];
        disposers.push(ctx.slots.register({ name: "tool.call.toolview", key: "image_generate" }, ImageGenRow));
        disposers.push(ctx.slots.register({ name: "tool.call.toolview", key: "role_manage" }, WorkbenchToolRow));
        disposers.push(ctx.slots.register({ name: "tool.call.toolview", key: "asset_manage" }, WorkbenchToolRow));
        disposers.push(ctx.slots.register({ name: "tool.call.toolview", key: "image_batch_generate" }, WorkbenchToolRow));
        ["image_history", "workbench_draft_update", "image_review", "reference_analyze", "reference_save_asset", "project_manage", "storyboard_manage"].forEach(function(key) {
          disposers.push(ctx.slots.register({ name: "tool.call.toolview", key }, WorkbenchToolRow));
        });
        return function() {
          disposers.forEach(function(fn) {
            try {
              if (typeof fn === "function") fn();
            } catch (e) {
            }
          });
        };
      });
    } catch (e) {
      try {
        console.warn("[dsh-image-workbench] \u804A\u5929\u51FA\u56FE\u5361\u7247\u6CE8\u518C\u5931\u8D25\uFF1A", e);
      } catch (x) {
      }
    }
  },
  __test: {
    WorkbenchPanel,
    RightbarWorkbench,
    SessionWorkbenchBridge,
    ConfigModal,
    ImageGenRow,
    WorkbenchToolRow,
    ImageWorkbenchSettings,
    SidebarIcon
  }
};
var name = client.name;
var inject = client.inject;
var apply = client.apply;
var __test = client.__test;

return module.exports;
} });
//# sourceMappingURL=/plugins/dsh-image-workbench/client.js.map
