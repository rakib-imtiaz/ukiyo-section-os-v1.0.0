// The "same person" key of an email address, for rules that must hold once per person (the welcome
// credits of a new web account, src/signup.ts). Not used to sign in: accounts keep the address as typed
// (lower case).
//
//   - lower case, trimmed
//   - a "+tag" in the local part is dropped for every domain (me+test@x.com → me@x.com)
//   - Gmail ignores dots and treats googlemail.com as gmail.com (J.Doe@googlemail.com → jdoe@gmail.com)
export function emailKey(email: string): string {
  const address = email.trim().toLowerCase();
  const at = address.lastIndexOf('@');
  if (at <= 0) return address;
  let local = address.slice(0, at);
  let domain = address.slice(at + 1);
  const plus = local.indexOf('+');
  if (plus > 0) local = local.slice(0, plus);
  if (domain === 'googlemail.com') domain = 'gmail.com';
  if (domain === 'gmail.com') local = local.replace(/\./g, '');
  return `${local}@${domain}`;
}
