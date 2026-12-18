const { contextBridge, ipcRenderer } = require("electron");
const names = [
  "studioSettings",
  "studioKey",
  "studioStop",
  "studioClose",
  "studioRepos",
  "studioRead",
  "studioChooseApp",
  "studioDirections",
  "studioPlan",
  "studioGameArtwork",
  "studioArtworkProject",
  "studioCatalog",
  "studioRevisionSave",
  "studioRevisionList",
  "studioRevisionRead",
  "studioConcepts",
  "studioReference",
  "studioBuild",
  "studioFit",
  "studioOpenFit",
  "studioExport",
  "studioReveal",
  "studioSculpt",
  "studioDownload",
  "studioReview",
  "studioArtwork",
  "info",
  "notices",
  "chooseFolders",
  "chooseDestination",
  "scan",
  "cancel",
  "query",
  "stats",
  "selectAll",
  "row",
  "read",
  "inspect",
  "convert",
  "annotate",
  "annotateMany",
  "saveAnalysis",
  "duplicates",
  "duplicateGroups",
  "geometryCompare",
  "geometryGroups",
  "geometrySelection",
  "transferPlan",
  "transferExecute",
  "reveal",
  "exportCsv",
  "assetPrepare",
  "assetCopy",
  "revealAssetCatalog",
  "ai",
  "setKey",
  "metadata",
  "saveCollection",
  "collectionMembers",
  "deleteCollection",
  "savedSearches",
  "view",
  "thumbnails",
  "stopThumbnails",
  "costProfiles",
  "saveCostProfile",
  "exportCostProfile",
  "importGcodeCost",
  "saveCostEstimate",
  "revealLocation",
  "costEstimate",
  "meshAnalyze",
  "meshPrepare",
  "readEdit",
  "meshExport",
];
const api = Object.fromEntries(
  names.map((name) => [
    name,
    (...args) => ipcRenderer.invoke("scout:" + name, ...args),
  ]),
);
api.onProgress = (callback) => {
  const listener = (_event, data) => callback(data);
  ipcRenderer.on("scout:progress", listener);
  return () => ipcRenderer.removeListener("scout:progress", listener);
};
api.onThumbnail = (callback) => {
  const listener = (_event, data) => callback(data);
  ipcRenderer.on("scout:thumbnail", listener);
  return () => ipcRenderer.removeListener("scout:thumbnail", listener);
};
api.onStudioProgress = (callback) => {
  const listener = (_event, data) => callback(data);
  ipcRenderer.on("scout:studioProgress", listener);
  return () => ipcRenderer.removeListener("scout:studioProgress", listener);
};
contextBridge.exposeInMainWorld("scout", api);
