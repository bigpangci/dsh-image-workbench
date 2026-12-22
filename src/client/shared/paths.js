// 历史 / 角色 / 素材图片路径拼装（纯函数）。
import { API } from './constants.js'

function libraryFilePath(entry, file) {
  const f = file || entry.cover || (entry.images && entry.images[0] && entry.images[0].file) || ''
  return API + '/file?lib=' + encodeURIComponent(entry.category) + '&id=' + encodeURIComponent(entry.id) + '&f=' + encodeURIComponent(f)
}

function libraryPath(entry) {
  return libraryFilePath(entry, entry.cover || (entry.images && entry.images[0] && entry.images[0].file) || '')
}

function libraryKey(entry) {
  return entry.category + ':' + entry.id
}

function historyImagePath(id, index) {
  return API + '/file?h=' + encodeURIComponent(id) + '&i=' + (index || 0)
}

function roleRefPath(roleId, refId) {
  return API + '/file?role=' + encodeURIComponent(roleId) + '&ref=' + encodeURIComponent(refId)
}

function styleSamplePath(styleId) {
  return API + '/file?style=' + encodeURIComponent(styleId)
}

function historyResourceAddress(historyId, index) {
  return 'dsh-resource://image-workbench/history/' + encodeURIComponent(String(historyId || '')) + '/' + (Number(index) || 0)
}

export { libraryFilePath, libraryPath, libraryKey, historyImagePath, roleRefPath, styleSamplePath, historyResourceAddress }
