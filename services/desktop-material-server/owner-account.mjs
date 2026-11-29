import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'

const deriveKey = promisify(scrypt)
const usernamePattern = /^[A-Za-z0-9][A-Za-z0-9_.-]{2,63}$/
const saltPattern = /^[a-f0-9]{32}$/
const hashPattern = /^[a-f0-9]{128}$/

function validPassword(password) {
  return typeof password === 'string' && password.length >= 12 &&
    Buffer.byteLength(password, 'utf8') <= 256
}

export function validOwnerRecord(owner) {
  return owner !== null && typeof owner === 'object' &&
    Object.keys(owner).length === 3 &&
    typeof owner.username === 'string' && usernamePattern.test(owner.username) &&
    typeof owner.salt === 'string' && saltPattern.test(owner.salt) &&
    typeof owner.hash === 'string' && hashPattern.test(owner.hash)
}

export async function createOwnerRecord(username, password) {
  if (typeof username !== 'string' || !usernamePattern.test(username) || !validPassword(password)) {
    return null
  }
  const salt = randomBytes(16)
  const hash = await deriveKey(password, salt, 64)
  return { username, salt: salt.toString('hex'), hash: hash.toString('hex') }
}

export async function matchesOwner(owner, username, password) {
  if (!validOwnerRecord(owner) || !validPassword(password)) {
    return false
  }
  const actual = await deriveKey(password, Buffer.from(owner.salt, 'hex'), 64)
  return timingSafeEqual(actual, Buffer.from(owner.hash, 'hex')) && owner.username === username
}

export function ownerForm(allowRegistration, message = '') {
  const action = allowRegistration ? '/owner/register' : '/owner/sign-in'
  const title = allowRegistration ? 'Create the owner account' : 'Owner sign-in'
  const instructions = allowRegistration
    ? 'The first account created becomes the owner. Complete setup now, before granting anyone else access.'
    : 'Use the owner account to authorize connected clients.'
  return `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title}</title>
<main>
<h1>${title}</h1>
<p>${instructions}</p>
${message === '' ? '' : `<p role="status">${message}</p>`}
<form method="post" action="${action}">
<p><label>Username <input required name="username" autocomplete="username" maxlength="64"></label></p>
<p><label>Password <input required type="password" name="password" autocomplete="${allowRegistration ? 'new-password' : 'current-password'}" minlength="12" maxlength="256"></label></p>
<button type="submit">${title}</button>
</form>
</main>
</html>`
}

