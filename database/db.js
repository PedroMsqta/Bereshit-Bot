const path = require("node:path");
const fs = require("node:fs");

const databasePath = path.resolve(__dirname);

const FILES = {
  INACTIVE_GROUPS: "inactive-groups",
  NOT_WELCOME_GROUPS: "not-welcome-groups",
  ANTI_LINK_GROUPS: "anti-link-groups",
};

const cache = new Map();

function filePathOf(fileName) {
  return path.resolve(databasePath, `${fileName}.json`);
}

function load(fileName) {
  const cached = cache.get(fileName);

  if (cached) {
    return cached;
  }

  const filePath = filePathOf(fileName);

  let list = [];

  try {
    if (fs.existsSync(filePath)) {
      const parsed = JSON.parse(fs.readFileSync(filePath, "utf8"));

      list = Array.isArray(parsed) ? parsed : [];
    }
  } catch {
    list = [];
  }

  const groups = new Set(list);

  cache.set(fileName, groups);

  return groups;
}

function save(fileName, groups) {
  const filePath = filePathOf(fileName);
  const temporary = `${filePath}.tmp`;

  fs.writeFileSync(temporary, JSON.stringify([...groups]));
  fs.renameSync(temporary, filePath);
}

function addGroup(fileName, groupId) {
  const groups = load(fileName);

  if (!groups.has(groupId)) {
    groups.add(groupId);
    save(fileName, groups);
  }
}

function removeGroup(fileName, groupId) {
  const groups = load(fileName);

  if (groups.delete(groupId)) {
    save(fileName, groups);
  }
}

function isGroupActive(fileName, groupId, invert = true) {
  const has = load(fileName).has(groupId);

  return invert ? !has : has;
}

exports.activateGroup = (groupId) =>
  removeGroup(FILES.INACTIVE_GROUPS, groupId);

exports.deactivateGroup = (groupId) => addGroup(FILES.INACTIVE_GROUPS, groupId);

exports.isActiveGroup = (groupId) =>
  isGroupActive(FILES.INACTIVE_GROUPS, groupId);

exports.activateWelcomeGroup = (groupId) =>
  removeGroup(FILES.NOT_WELCOME_GROUPS, groupId);

exports.deactivateWelcomeGroup = (groupId) =>
  addGroup(FILES.NOT_WELCOME_GROUPS, groupId);

exports.isActiveWelcomeGroup = (groupId) =>
  isGroupActive(FILES.NOT_WELCOME_GROUPS, groupId);

exports.activateAntiLinkGroup = (groupId) =>
  addGroup(FILES.ANTI_LINK_GROUPS, groupId);

exports.deactivateAntiLinkGroup = (groupId) =>
  removeGroup(FILES.ANTI_LINK_GROUPS, groupId);

exports.isActiveAntiLinkGroup = (groupId) =>
  isGroupActive(FILES.ANTI_LINK_GROUPS, groupId, false);
