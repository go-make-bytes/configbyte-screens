# Changelog

All notable changes to this package are recorded here. It follows [Keep a Changelog](https://keepachangelog.com/),
and the package is consumed as a pinned git tag.

## v0.26.0

The host moves its own `uibyte` pin to v0.28.0 and reads back one copy with `npm ls uibyte`. Nothing else must be
done: a service that declares no name by language is shown as before.

### Added

- **A service's name in the reader's language.** Where a service declares `labels` for itself in the register's list,
  its group of boxes on a role's or a user type's page, and History, name it in the person's language.
- **A line under *Starts from*,** while *Empty* is chosen and files are prepared: a company opened empty can take a file
  only while nobody of it has access.

### Fixed

- A person who has access but has never signed in to the workspace is marked *invited, not signed in here yet*, as an
  invited one is: in Users, the person's panel, the filter and its count (now *Has not signed in here yet*), a company's
  administrators and the deployment admins.
- A sign-in that ended is said on the sign-in page the quiet question comes back to, once. Before, the page came back
  with no word of it.

## v0.25.0

The host moves its own `uibyte` pin to v0.27.0 and reads back one copy with `npm ls uibyte`. A host whose
permissions depend on one another hands the new `roles.needs` option.

### Added

- **A box that needs another box.** With `roles.needs` (which permission needs which), ticking a box on a role's or a
  user type's page ticks what it needs, holds that box ticked and says which boxes need it. One saved earlier without
  the needed box says so on opening and is mended by the next save. Without the option nothing changes.
- **A line beside the invitation on a company's page,** while a starting file can still be applied and none is: apply
  it before inviting, because once somebody of the company has access it can no longer be applied.

### Fixed

- A user type's page asks before changes not saved are left, as a role's page does. On both the question also comes
  from the workspace menu and Sign out, a reload or a closed tab asks through the browser, and nothing is asked when
  nothing is unsaved: after a save whose list could not be read again, or after somebody else's change. The question
  is brought into view with the focus on *Stay*, over a phone's menu too; what was asked for while a save was on its
  way happens once the save lands.
- A sign-out that does not complete is said over the page, not only beside the button.
- A save that lands after another role or user type was opened no longer marks that one as unsaved.
- A long box name wraps in the list of user types instead of being cut.
- A role's or user type's page opened again shows what the register holds then: it no longer stays at "Reading…", and
  a save no longer writes an old form over another person's change.
- A starting file that was applied is still said to be applied after the same file is applied again and refused, and
  after the company's page is left and opened again.
- A line about a workspace (access ended, or a chosen one gone) is no longer marked as told by a page that did not
  draw it: the page to choose says a gone one too, and a tab opened to sign in again or the first run leave the lines
  for later.
- The pages no longer say that somebody has signed in where only access is known: a company "has had its first person", and
  people "have access".
- Latvian: a person's name stands where it needs no case ending or word of a gender, and taking access away is
  *noņemt* throughout.

## v0.24.0

**Before a host takes it:** the coordinator (configbyte) that takes a quiet sign-in goes first, or together with the
host's release. An older one does not know the request and may send the person to the authority's sign-in page instead
of answering quietly.

### Added

- **A person already signed in is not asked again.** Opened without a session, or when its session ends, the admin app
  asks the sign-in authority once, without showing a page, and shows its sign-in page only when nobody is signed in
  there. A tab left on the sign-in page asks again when the person comes back to it. After *Sign out* a tab does not
  sign anybody in by itself.
- **The address that was opened is opened again after the sign-in,** instead of the app's first screen.

A sign-in that asks for a recent one, for the deployment's own area, is unchanged.

## v0.23.0

Built on `uibyte` `v0.26.0`, which adds a notification bell. A host moves its own `uibyte` pin to the same tag; nothing in
these screens changes.

## v0.22.0

Built on `uibyte` `v0.25.0` (unchanged): no move of a host's own `uibyte` pin is needed. A host that gives no
`assistantTools` sees no change but one, for every host: leaving a role's page with changes not saved, by a link, a tab
or another role, now asks first instead of dropping them.

### Added

- **A role's page shows what the assistants' tools need**, for a host that lists them (`assistantTools`, with
  `assistants` on): a mark and an **i** on each box a tool needs, with the tools under it; a count on each group; a line
  on a ticked box whose tool still lacks another box, which moves to that box; and a switch that shows only the marked
  rows. No tick is changed by any of them.
- **A page of the assistants' tools**, `/people/assistants/tools`: what each does, whether it changes data, which boxes
  it needs and which roles hold them, with a search. It is reached from the Assistants tab, a role's page and an opened
  assistant, whose role names now lead to the role.

## v0.21.0

**Before you deploy:** configbyte v0.5.0 goes first, or together with the application built on this release: an
older one refuses every change these screens make.

- **No anti-forgery token is read or sent.** The coordinator refuses a change that another origin's page sent.
  `csrfFrom` is gone.

## v0.20.0

Built on `uibyte` `v0.25.0`: **move a host's own `uibyte` pin with this one.**  **Needs a host on Vue Router 5 and Pinia 4**
(and vue-i18n 11.5 or newer); no screen, prop or word changes.

### Changed

- **Every package is at a current release, and the package is developed on Node 26** (`.nvmrc`), with Vite 8,
  Vitest 5, TypeScript 6 and vue-tsc 3.
- **The peers moved:** `vue-router` 4 → 5, `pinia` 2 → 4, `vue-i18n` 11.1 → 11.5.
- **A tab's session storage now also holds Vue Router's own key**, `vue-router:scroll`. It is an empty record as long as
  the host's router sets no `scrollBehavior`. A host that sets one stores each page's path there, a company's id among
  them.

### Fixed

- **A host's everyday app carries none of the admin screens' code.** The package now says which of its modules have side
  effects (stylesheets and components' styles only). Without that, a host built with Vite 8 kept the deployment area's
  stores and requests in an app that only uses the sign-in page.
- **The phone's tab bar holds five places.** With more menu entries than that, it keeps four and a *More* that opens the
  whole menu. A host names its four in `bar`; without it, the first four. *People & access* reads *People* in the bar
  (*Cilvēki* in Latvian).

## v0.19.0

Built on `uibyte` `v0.21.0` (unchanged): no move of a host's own `uibyte` pin is needed. **Needs** a coordinator that
says `workspace.printsContacts` in its identity answer, set up to name the products that print contacts; against an
older one, or with none named, *Contacts on documents* is not offered to any company.

### Changed

- **Contacts on documents is offered only to a company that prints them.** A company none of whose products prints a
  person's contacts no longer sees the block on a person's page, with its fields and its line about the person's own
  page.

### Fixed

- **History says what happened to a person's contacts.** A change or a clearing of *Contacts on documents* now reads
  in words, in Latvian and English, naming the person, or as the person's own when they wrote it; it read *changed
  something this list has no words for yet*.
- **A position refused for a character that cannot be seen says so.** It was said to be longer than 100 characters;
  that sentence is now shown only for a position that is.

## v0.18.0

Built on `uibyte` `v0.21.0` (unchanged): no move of a host's own `uibyte` pin is needed. **Needs** a register that
serves each member's `contacts` in the access list and takes `PUT …/users/{user}/contacts`; against an older one the
block shows empty fields and a save is refused.

### Added

- **Contacts on documents**, a block on an open person in People & access, above the note: *Position on documents*,
  *Phone* and *E-mail*, saved with *Save contacts* by an administrator, and shown again from the access list. Each
  field is checked before anything is sent (at most 100 characters; a phone of digits and spaces with at most one
  leading plus; an e-mail with one at sign and a dot after it), and a field the register refuses is marked and named
  in the sentence. The block is not offered for a person whose access ended. Words in Latvian and English.
- `Member.contacts` and the `Contacts` type; the people store's `setContacts`.
- `ApiError.errors`: the field list of a refusal, each entry a field (a name or a number) and a short reason word.

## v0.17.0

Built on `uibyte` `v0.21.0` (was `v0.20.0`): move a host's own `uibyte` pin to the same tag together with this one,
then read `npm ls uibyte` back: one copy.

### Changed

- The lines that say a person's access to a workspace ended (over the page, and above the rows of the page to choose)
  are drawn as a notice, in the amber of the kit's new third outcome, with their words unchanged. The line that a
  chosen workspace is gone stays a refusal. The page to choose takes the kit's `ActOutcome` for its line.

### Fixed

- A call refused because the page was opened for another workspace than the one the session is in now is answered
  by the page's notice alone. No screen draws an error state, a *try again*, a refusal line or a conflict line
  because of it any more: the invite form no longer says the person is already in the workspace, the reads of People
  & access, History, Export / Import and the Deployment area leave the page as it was, and what was typed is kept.
  Every other refusal is drawn as before. Showing a personal code answers `why: 'moved'` for it (the `Revealed` type).
- Signing in again in the Deployment area keeps the address of the list a page belongs to, never the address of one
  company, so no company's id is held in the tab's session storage.

## v0.16.1

### Fixed

- An application with a session store of its own can now set the workspace its page was opened for (`openedFor`), so
  its requests carry it. `forgetOpenedWorkspace` is exported too, for a host's own tests.

## v0.16.0

Built on `uibyte` `v0.20.0` (was `v0.19.0`): move a host's own `uibyte` pin to the same tag together with this one,
then read `npm ls uibyte` back: one copy. **Needs** a coordinator that lists a person's workspaces in its sign-in
answer and judges the `Workspace-Id` header. A host that changes nothing else gets all of this in its admin app.

### Added

- **The line under the brand names the workspace the person is in.** Plain words for a person in one workspace; for a
  person in several, a button that lists them and starts a sign-in for the one chosen. The footer and the brand are
  as they were.
- **A page to choose a workspace**, for a person who is in several and signed in to none, drawn before the first run.
  It is exported as `ChooseWorkspace`, for a host that wants it in its own sign-in look.
- **Every call names the workspace the page was opened for** (`Workspace-Id`), except the calls that ask where the
  person is. A call the coordinator refuses for naming another workspace than the session's holds the page with a
  notice that cannot be closed, and one button to load it again. The module that keeps the value is exported
  (`workspaceHeaders`, `isOtherWorkspace`, `whenWorkspaceMoves`, `workspaceMoved`, `workspaceOpenedFor`): a host's own
  client reports a refusal with `workspaceMoved()`, and may add a listener of its own beside the frame's.
- **A first read of who is signed in that names the other workspace is read once more**, instead of showing that the
  coordinator is not answering.
- **Two lines over the page**, each said once and then reported to the coordinator: the person's access to a
  workspace has ended, and a workspace they chose is gone. With one workspace left, the sign-in for it starts by
  itself.
- **People & access words the refusal of ending the last deployment administrator's access** in a sentence of its own.

### Changed

- **A sign-in answer read again after a sign-in in another tab compares the workspace too.** The same person in another
  workspace now drops the page and loads it again, as another person does.

## v0.15.2

Built on `uibyte` `v0.19.0` (was `v0.18.0`), so a host that moves to that kit version keeps one copy of it. No
screen changes, and there is nothing new to deploy.

### Changed

- **The kit pin is `uibyte` `v0.19.0`.** Move a host's own `uibyte` pin to the same tag together with this one, then
  read `npm ls uibyte` back: one copy.

## v0.15.1

Built on `uibyte` `v0.18.0`, unchanged. Nothing new to deploy.

### Fixed

- **The companies list shows each company's number of administrators.** The column was given the list's lowest
  priority, which the list hides at 1100 pixels wide or less, and the page is never wider, so the count was hidden at
  every width. It now stays at every width, and a narrow row shows it beneath the company's name.

## v0.15.0

Built on `uibyte` `v0.18.0`, unchanged. **Needs** a coordinator whose sign-in answer carries `signedInAt` and
`deployment` and whose area answers below `/deployment`, and a role register whose company rows say whether somebody of
the company has signed in (`entered`). A host whose served-pages list is fixed adds the area's addresses
(`/deployment/companies`, `/deployment/companies/new`, `/deployment/companies/{id}`, `/deployment/admins`, and the
sign-in tab's own `/deployment/sign-in-again`).

### Added

- **The deployment's own group in the menu.** Last, after everything a person configures in their own company, shown
  by the sign-in answer alone: *Deployment*, with *Companies* and *Deployment admins*, to a person who manages a
  deployment that serves many companies. A person shown it who configures nothing else sees only the group, and the
  app's first address opens *Companies*. A deployment that could not be read draws no group. A person who is not shown
  the group and types an address of the area reads the area's refusal of them as a line, never a sign-in page, and never
  data.
- **Companies.** Every company the deployment serves, with its products by their names, its administrators counted,
  and the day it was opened; *Find a company* and pages of 25 in the browser; a failed read says so, with *Try
  again*.
- **A company's page.** Its products as boxes that save at once, with the reason beside a box that cannot be changed
  (a product that needs another, a product another needs, a product whose services have not started) and a question
  asked in place before one is taken; its administrators, counted with the company and named only when someone presses
  to see them (showing them is recorded), invited with a name and a personal code and removed after a question; and
  the starting configuration, applied from the files the deployment keeps while nobody of the company has signed in,
  with a band and a line for each part saying what became of it. The names close again after an invitation or a
  removal, and are shown only by the press, every time; the company is read again for its count. A part of a file that
  its owner refused is said in these screens' own words, never the owner's title or detail. A company's answer that
  does not say whether somebody of it has signed in is read as *somebody has*: the page says its configuration is its
  people's now and offers no starting configuration; only an explicit `entered: false` offers one.
- **Open a company.** A page of its own: name, language, products (with the same guard), *Starts from* (*Empty* or a
  prepared file) and the first administrator by name and personal code, written together or not at all. Every answer is
  worded: a name taken is said under *Name*, an unreadable file or services still starting say nothing was opened, and
  an opening lands on the company's page with a band that says what became of its file, a line per part. What was typed
  is held in the form (a component of its own, taken away when the area refuses the person) and the one request, and
  nowhere else.
- **Deployment admins.** One recorded read, said on the page; adding by personal code and country alone (the form is a
  component of its own, taken away when the area refuses the person); removing after one question, naming the person
  on the row, asked in place; no row is marked as the person looking. The last admin who has signed in keeps a button
  that is off, with the reason. After any removal who is signed in is read again: a person who no longer manages the
  deployment is moved off the area, otherwise the list is read again, and the page never stays on loading.
- **The first run**, in place of everything and before the menu, in both kinds of deployment: the company's name and
  language; services still starting keep the form; when done the app opens on *Companies* or as for any administrator,
  with a line that the company is set up. A sign-in too old for it is always the line that asks to sign in again, in a
  new tab, whatever is held about managing the deployment (the person manages nothing yet); what was typed stays in the
  form, and once the same person has signed in again, by the server's answer, the button can be pressed again.
- **Signing in again.** Entering the area, when the browser's clock says the sign-in is older than the deployment asks
  for, shows a page that starts a recent sign-in and returns to the address being opened (kept in the tab's session
  storage, and opened only if it is one of the app's own routes). The clock is only a first guess: never twice in a row,
  at most once for a sign-in time (once the server has accepted a call of the area for it, only the server's own
  refusal brings the page back), and never for a person who is not shown the area. In the middle of an act, a sign-in
  too old puts a line over the page and offers a new tab at `/deployment/sign-in-again` that signs in again, says it
  can be closed, and takes its mark off once it has. The first tab trusts only the server: *you signed in again* is the
  same person with a later sign-in time.
- **A form is never sent as another person.** A page of the area pins the person it was opened for. Before every act,
  and every read of people (a company's administrators, the deployment admins), the sign-in answer is read again from
  the network (`cache: 'no-store'`) and compared; every tab with an area page open compares when it is looked at again
  and on the sign-in tab's hint. A different person, or nobody, sends nothing, drops what the area and the form hold, and
  loads the app again. An answer for the same person that lacks its deployment part keeps the part held. A page left
  while an answer was out sends nothing. No list of people in the area is read again without the comparison.
- **The sign-in answer's new members** (`signedInAt`, `deployment`) are read and typed on `useAdminSession`
  (`managesDeployment`), and `err:session:signInTooOld` is a named refusal beside `err:session:assuranceTooLow`
  (`isSignInTooOld`, `isAssuranceTooLow`). The routes are exported as `DEPLOYMENT_COMPANIES`, `DEPLOYMENT_COMPANY_NEW`,
  `DEPLOYMENT_COMPANY` and `DEPLOYMENT_ADMINS`.

### Changed

- **A sign-in start follows only an `http://` or `https://` address.** Any other answer, for any way of signing in, is
  told as a sign-in that did not start.
- **The sign-in start can ask for a recent sign-in.** `POST /login/start` carries `recent: true` only when a page of
  the area asks; every other start sends the body it sent.
- ***Nothing here for you to configure*** is said only to a person who configures nothing and is not shown the
  *Deployment* group.

### Fixed

- **The invitation's refusal for a deployment that cannot add people** is said in Latvian without the word for
  registering.

## v0.14.1

Built on `uibyte` `v0.18.0`, unchanged. Nothing new to deploy.

### Fixed

- **History draws an assistant's setup as lines of its own.** An assistant is a member of kind service, so its lines
  (added, given a role, removed) were folded into *… lines about the services this workspace runs on*; each is now a
  line of its own, and the default user type an assistant gets when it is added is not drawn, as for a service.

## v0.14.0

Built on `uibyte` `v0.18.0`, unchanged. **With `assistants`, needs** a membership register that reads its assistants
whole (`GET …/assistants?whole=true`; rolebyte v0.4.0) and a coordinator with the assistants' connections routes
(configbyte v0.2.0). Without it nothing changes.

### Added

- **People & access › Assistants**, when the host sets `assistants: true`: a fourth tab with the workspace's
  assistants, each one person's own, with its person, roles, connected AI apps and when one was last used; adding one
  for a person; an assistant's page with Rename, its person, its roles, its connected apps each with Sign out, and
  Remove, which signs its apps out first. Routes `/people/assistants` and `/people/assistants/:id`, exported as
  `PEOPLE_ASSISTANTS` and `PEOPLE_ASSISTANT`.
- **History says the assistants' setup lines:** *added the assistant «…» for …*, *renamed the assistant «…» to «…»*,
  *removed the assistant «…»*, and *added the role «…» with the first assistant*.

## v0.13.0

Built on `uibyte` `v0.18.0`, unchanged. **Needs an authority that reads the card on its own sign-in page** (authbyte
v0.4.0): against an older one, the card's sign-in is refused there and comes back as not completed.

### Changed

- **The card signs in on the authority's own page.** Its button starts a sign-in like every other way:
  `POST /login/start` with `{ "method": "webEid" }`, and the browser goes to the authority, which reads the card there
  with the card software and sends the browser back. A way's `flow` now says what kind of way it is, the person's ID
  card (`card`) or an authority's own sign-in page (`redirect`), and picks the sentence under the buttons; both are
  started the same way, so a deployment's configured ways stay valid as they are.

### Removed

- The card lane: these screens no longer call `/login/webeid/start` or `/login/webeid/complete`, and no longer load
  the card software's browser library, so a host need not serve `/web-eid.js` for them.
- From the package's exports: `signChallenge`, `isCardSoftwareMissing`, `CardError` and `CARD_SOFTWARE_URL`.
- From `SignInPage`: the `waiting-for` and `software-missing` props and the `cardFailed` message. Waiting for the card
  and the missing card software are said on the authority's page now.

## v0.12.1

Built on `uibyte` `v0.18.0`, unchanged. Needs a coordinator that takes the chosen way at `/login/start`: configbyte and
flowbyte-bff do since their OpenID Connect release.

### Changed

- **A redirect sign-in names the way the person chose.** `/login/start` is sent `{ "method": "<the way's key>" }`, so
  the coordinator asks the authority for that way, and the authority goes straight to it rather than showing its own
  list of ways first.

## v0.12.0

Built on `uibyte` `v0.18.0`, unchanged. **Needs a configbyte that sets its cookies as `__Host-`** (same day): against
an older one served over https, every change is refused, because the anti-forgery token is no longer read from the
plain-named cookie there. v0.11.1 was never tagged; its change is here.

### Security

- **The anti-forgery token is read from the coordinator's own cookie only.** On an https page the screens read
  `__Host-configbyte_csrf`, which only the coordinator's host can set, and never the plain-named `configbyte_csrf`:
  a copy another host planted under that name, listed first, made every change send a token the coordinator refuses.
  A page over plain http falls back to the plain name, as a development coordinator sets it.

### Changed

- When a deployment cannot take an invitation just now, People & access says *"This deployment cannot add people just
  now, so nobody was invited."*, where it said *register*.

## v0.11.0

People & access says how each person signs in, keeps a note about each person, and can invite a person.

Built on `uibyte` `v0.18.0`, unchanged. It needs the membership register to answer what is listed below under
*What the register must answer*; against a register that does not yet, the screens still work, and simply have
nothing to say about how people sign in.

### Added

- **How each person signs in, under their name.** The Users list says what names the person: their email, or
  *personal code · LV* and the code masked (one bullet for each character it has, never more than sixteen), or *no
  sign-in behind them*. When the register could not read it, the list says so once above it and shows none.
- **Showing a personal code.** An open person starts with the same, and an active person who signs in with a card
  has **Show personal code**: pressed, the code is shown with its country until **Hide**, until another person opens or
  the panel closes. It is never kept anywhere but the open panel. The panel says, always, that showing it is recorded
  by the access audit service; a code the register would not show (it could not record the showing, or there is
  none) is not shown, and the reason is said in words. A person invited and not yet signed in has their code drawn
  masked with no way to show it: an invitation is anyone's to send, so their code is shown to nobody.
- **A note about each person.** Written by an administrator under the person's sign-in, up to 1,000 characters with
  line breaks kept, saved with **Save note** (not offered while it is unchanged). The first words follow the name on
  the list. A revoked person has no note: it went with their access, and none is offered to write.
- **Invite a person**, at the top right of Users: a name and a personal code with its country (Latvia first, then
  Estonia and Lithuania), the code in the kit's identity-code field. A name or a code left out is said before
  anything is sent, and so is a code that cannot be used. The invited person's row reads *invited, not signed in yet*.
- **History** says *changed the note on …* and *cleared the note on …*, in both languages.
- Words for all of it in English and Latvian.
- **A person's own words stay apart from the text around them.** A name, an email and a note are each drawn
  isolated, deciding their own direction, so a character that turns text right to left inside one cannot carry the
  words beside it along.

### Changed

- A person invited and not yet signed in reads *invited, not signed in yet* where it read *has not signed in yet*, in
  the list and on the person. The filter that counts them keeps its name.

### What the register must answer

- `GET tenants/{id}/access` answers `{"members": […], "signInRead": true}`. Each member carries `"note"` (text, empty
  when none), and each person `"signIn"`: `{"signsIn": true, "email": "…"}`, or `{"signsIn": true, "country": "LV",
  "length": 11}` for a personal code, or `{"signsIn": false}`; for a person invited and not yet signed in, only
  `{"country": "LV", "length": 11}`, or `{}`. When `signInRead` is `false`, no member carries `signIn`. An answer without `signInRead` is read as `true`.
- `PUT tenants/{id}/users/{user}/note` with `{"note": "…"}`: `200` when saved; `422` when refused; `404` when the
  person is not there.
- `POST tenants/{id}/people` with `{"displayName": "…", "identityCode": "…", "country": "LV"}`: `201` when invited;
  `422` when refused; `409` when the person is already in the workspace; `503` when the deployment cannot register
  people.
- `POST tenants/{id}/users/{user}/identity-code`, answering `{"code": "…", "country": "LV"}`: `404` when there is
  none; `409` for a person not active here; `503` when the showing could not be recorded, in which case nothing is
  shown.
- The register's history may carry `noteChanged` lines with `{"cleared": true|false}`, written under the
  administrator, about the person.

## v0.10.0

History speaks of a workspace's services as services, in the reader's language.

Built on `uibyte` `v0.18.0`, so People & access's tabs take the kit's new look (one underline under the chosen tab, a
strip that scrolls within itself instead of wrapping): move the `uibyte` pin together with this one, then
`npm ls uibyte` reads one copy.

### Added

- **`history.services`** — the host's word for a service, by the key it is a member under (`svc:orders`) or by the
  service key a role names (`orders`). History names the service by it — in its lines, where a run of its lines folds,
  and in the service a role is given in — and by the name the register holds where the host gives none.
- **`history.grants`** — the host's word for what a level of a service's ladder lets its holder do, keyed `group/level`
  (`stock/clerk`). The register's own levels are named by the screens in both languages (*see who is in the
  workspace*, *see the Chart of authority*, *see the workspace's roles*, *report where it uses the roles*, *administer
  the workspace*).

### Changed

- A line giving or taking a service's role says what the level lets it do — *gave Order service «see the Chart of
  authority» in People & access* — and its group and level only where nothing names them.
- A service **was connected to this workspace** where a person *accepted the invitation*.
- The *was given the user type «…», as everyone new is* line is no longer drawn for a service; a person's stays.

## v0.9.0

Export & import says what a file carries, area by area, and what an import would do to each item, in words.

### Added

- **The Export card is by area.** The host's lines sit under the name of the section they describe, in the
  coordinator's order, only for the sections the deployment runs. With `register` set and the register run, the
  register has a group of its own (*the list of services and their boxes this deployment runs on*), and under the
  groups a line says what is not in the file today. After a download the card names the areas the file carries.
- **The file chip says where the file came from**: *from this workspace* among the facts under its name, or *from another
  workspace* on the chip's own line, which a narrow screen never cuts off (*edited since export* then joins the facts);
  nothing when the file names no workspace. The raw workspace id is no longer shown.
- **Items by their names from the file, and changes in words.** A preview row is drawn by the name the file gives the
  item (its `labels` in the language the screen speaks, else `label`, `name`, `displayName`), with its key after it.
  What happens is said in words: *new in the file*, *its name changes*, *taken out of use*, *restored*; a refusal says
  what to do about it. A skipped item is *not taken*, and the tally counts it when there is one. The membership
  register's services, role rungs and boxes are named from its own shape.
- **Host option `transfer`**, for what the screens cannot know, and `PartWord.count` and `PartWord.area`:

  ```ts
  sections: {
    orders: {
      parts: [{ key: 'priorities', word: 'admin.parts.priorities', count: 'admin.counts.priorities', area: 'workflow' }],
    },
  },
  transfer: {
    // a report key that is not the item's `key` or `number`, such as `order/1`; `list` holds the part's items
    // as the file has them, so check a value's type before using it
    find: (section, part, key, list) =>
      list.find((i) => typeof i.entityKind === 'string' && typeof i.number === 'number' && `${i.entityKind}/${i.number}` === key),
    // a changed member the screens have no words for, said as "its … changes"
    members: { noticeDays: 'admin.members.noticeDays' },
    // a row in the host's own words; null keeps the screens' own
    describe: (row) => (row.part === 'links' ? { name: 'A link', change: 'a new link', area: 'workflow' } : null),
  }
  ```

  `count` is a message with `{n}` and plural forms, said when a part's unchanged items fold (*14 unchanged: 2
  priorities, 5 stages*); `area` is the key of the host's entry where the part's items are taken out of use.
  Exported: `TransferOptions`, `TransferRow`, `TransferWords`.
- **An area that refuses is named with its reason**: *{area} refused this file: you do not hold the box that imports
  it*, or its part is out of shape, or the owner's own title; told apart from an area that did not answer, which is
  named too. The stop line under the preview names the areas either way.
- **After an Apply that landed**, the first area whose changes landed ends with *See them in History →*, which opens
  History at the person who applied it.
- **A rolled-back Apply says what stayed.** A restore never removes, so what the file added is still there: it is
  listed by part and name, and when the host names where each part is taken out of use, those screens are linked. A
  part whose service could not write says whether it did not answer or refused, and why.
- **A file that names the workspace** (its name or its corporate login) is said in one sentence in the register's area,
  with what the workspace keeps. Neither is a row or counted.
- **History's `who` also takes a person's key** (`/history?who=sub:…`): the person is the member whose id or key it
  is. The address is kept as it was given.
- **A role that came with the workspace is said to be shipped** when its delete is refused and the roles, read again,
  carry that mark: *came with the workspace and is never deleted. Rename it, or change what it holds.*
- `Identity.workspace`: the workspace's own name and what it was given, `null` when it could not be read.

### Changed

- The screen is called *Export & import* (*Eksports un imports*).
- The words say *file* where they said *document* and *part* where they said *section*, and the fold says what it holds
  by part (*{n} unchanged: {parts}*). New words are in English and Latvian.
- A section whose service refused the file at preview is badged *refused* and one that did not answer *failed*; after
  an Apply a section that did not write is *could not write*.
- After a download the card names the areas the file carries, where it said how many sections it had.
- **The Apply's outcome is drawn first under the file**, above the rows of the preview; the ways on stay last.
- A group's count says its changes apart from what it refused and what it does not take (*4 changes · 1 refused*),
  and *no changes* when nothing changes. The column of items is headed *item*.
- Names that arrive in an answer or in the chosen file — a section nobody owns is reported under the name the file gave
  it — are looked up as names only: a section called `constructor` or `__proto__` is drawn by that name and finds
  nothing it does not hold. A value of the file that is not a word or a number names nothing, and never stops the
  screen; each part of a file is indexed once, so a long file is named in one pass.

### Removed

- The words `export.sections`, `file.workspace`, `summary.unchanged` and `line.failed`.

## v0.8.0

History opens from its address, asks each service for one person's lines, and says names where it printed keys.
People & access has an address for each tab and for each person, role and user type, filters its list of people, and
opens a role and a user type on a page of their own.

Built on `uibyte` `v0.17.0` (People & access draws its user types and roles with the kit's `Chip`): move the
`uibyte` pin together with this one, then `npm ls uibyte` reads one copy.

### Added

- **The address holds History's filters.** `/history?show=people,configuration&who=<member id>`: `show` the ticked
  areas' keys (absent when every area is ticked; one naming none of the areas on screen means all of them), `who` a
  member's id or `operator`. History reads them on open and when the query changes, and writes ticks and *Who* back
  with `router.replace`. `vue-router` is already a peer; the screen now reads the route.
- **Only a ticked area is read**, when it is ticked. A history source may say `locked: () => boolean`: it is never
  read, and an area whose sources are all locked has no tick.
- **Who** lists the workspace's people from the people list, plus *Whoever runs the deployment*, and restarts every
  ticked stream with `actor=` the person's key (or `operator`). A line shows only when it begins with the one chosen.
- **Names where keys were.** An actor that is not a typed key reads as *Whoever runs the deployment*, a typed key the
  list does not hold as *Someone not in the list*; a service's role, a corporate login (named when it is Microsoft or
  Google, its address under the line) and what a position sees (the boxes added and taken away) are said in words.
- **The services' own lines fold** into one line per run, and the operator making someone an administrator is one line.
- **Host options** `history.entitlements`, `history.boxes` (message keys, by service or `service/feature`, and by
  permission) and `history.prepare(areas)`, called with the ticked areas' keys on open and when a tick turns on:

  ```ts
  history: {
    filters, sources, describe,
    entitlements: { orders: 'admin.history.entitled.orders' },
    boxes: { 'orders/order:edit': 'admin.history.boxes.edit' },
    prepare: (areas) => areas.includes('orders') ? readOrderNames() : undefined,
  }
  ```
- `describe` receives a second argument, `names.member(subjectKey)`: a member's name from the list the screens already
  hold (empty when it does not hold them), so a host's sentence names a member without reading the list again.
- **People & access has an address for everything open.** `/people` Users · `/people/users/:id` a person ·
  `/people/roles` · `/people/roles/new` · `/people/roles/:id` · `/people/user-types` · `/people/user-types/new` ·
  `/people/user-types/:id`, all children of the one `/people` route, so the sidebar's entry is marked on each. The
  route names are exported (`PEOPLE_ACCESS`, `PEOPLE_USER`, `PEOPLE_ROLES`, `PEOPLE_ROLE`, `PEOPLE_ROLE_NEW`,
  `PEOPLE_USER_TYPES`, `PEOPLE_USER_TYPE`, `PEOPLE_USER_TYPE_NEW`). An id the lists do not hold opens its list.
- **The head** says *{n} people · {a} administrators · {s} services*, and each tab carries its count.
- **Users.** The band of people who hold nothing across the workspace yet (the first five by name, then *+ n more*);
  counts that are the filters (*Everyone*, *Administrators*, *Nothing across the workspace*, *Has not signed in yet*,
  *Not signed in for 30 days*); filters for user type and role; *Show people who lost access*; *Find a person*, which
  ignores case and the marks over letters; 25 a page. A person opens beside the list, or alone with a way back, from
  their own address, with the chart's note on their user type and a link to History at that person
  (`/history?who=<member id>`). The user type the chart gives is drawn with a dashed border and says so.
- **Roles are a list and a page each.** The list says what each role is for, how many of the boxes it can be given it
  holds, and whether it shipped. A role's page has *What it is for*, which is now read and sent with the name
  (`{ name, description }`, on making a role and on changing one), and counts the changes not saved yet.
- **User types are a list and a page each**, with the chart's positions that give one shown as a flag, and Delete
  inside the page.
- **Host option `roles.settings`**, the host's own choices of a role, listed under the roles. Exported:
  `RoleSetting`, `RoleBoxOptions` and `ApiError` (what a setting's `write` throws when a change is refused):

  ```ts
  roles: {
    groups,
    settings: [{
      key: 'creatorRole',
      word: 'admin.settings.creatorRole.word',
      note: 'admin.settings.creatorRole.note',
      read: async () => currentRoleId(),                       // '' for none
      write: async (roleId) => { await saveRoleId(roleId) },   // throws ApiError when refused
      saved: 'admin.settings.creatorRole.saved',                // given {role}
      holds: 'admin.settings.creatorRole.holds',                // given {role}: said when deleting that role is refused
      refused: 'admin.settings.creatorRole.refused',            // optional, given {role}: said when write throws a 400
    }],
  }
  ```

### Changed

- The register's area key is `people` (it was `configbyte-people`), so `/history?show=people` opens the register alone.
- The area closing each line is the word of its tick, and a service that does not answer is named by its area:
  *{area} is not answering…* and *Could not read the changes in {area} ({reason})…*, with the refusal's words, never its
  code. The words' placeholder is `{area}` (it was `{service}`).
- The register's section is called *People & access* in History and on Export & import whenever the host gives it no
  title.
- The list is drawn with the kit's page header, day list and state block.
- **People & access reads each list once a visit, and an act reads again only what it changed**: a person's acts the
  people; a role's Save the roles (and the people when its name changed); a role's delete the roles; a user type's Save
  the user types (and the people when its name changed); its delete and the corporate login the user types. The
  chart's positions are read when a person or the user types are first shown, the restricted fields when Roles first
  opens.
- **How many people hold a user type is counted from the people already read** (persons whose access is not revoked
  and whose own user type it is), not from the register's count, which includes services.
- The Users lead is the word `configbyte.people.users.lead` (it was `configbyte.people.lead`); the band's heading is
  *Nothing across the workspace yet ({n})* and its line says they may still hold something inside a product. New
  words are in English and Latvian; the Latvian is for a native speaker's read.
- A role's *shipped* and *made* lines, the corporate-login flag and the *New role* and *New user type* buttons are
  worded anew.

### Removed

- `HistorySource.chip` and the `configbyte.history.chips` words: a line's area is its tick's word.
- The *People* column and the *Acts* column of the user types list, with the words `types.columns.people`,
  `types.columns.acts`, `types.edit` and `types.form.edit`; Edit and Delete move into a user type's page.
- `configbyte.people.lead`, now `configbyte.people.users.lead`.

## v0.7.5

Built on `uibyte` `v0.16.0`, so a host that also uses the kit's newer options (a split view sized to its list; a
fold that goes back, keeps matches and draws rows) carries one copy of the kit. Nothing this package draws changes:
the kit's existing pieces draw what they drew before.

## v0.7.4

Built on `uibyte` `v0.15.0`, so a host that also uses the kit's newer pieces (a text field, a select, a file-pick
button, and their compact size and button look) carries one copy of the kit. Nothing this package draws changes:
the kit's existing pieces draw what they drew before.

## v0.7.3

Built on `uibyte` `v0.13.1`, the kit's fix that keeps the identity-code field from moving the form's button
when the box is left, so a host that uses that field carries one copy of the kit. Nothing this package draws
changes.

## v0.7.2

Built on `uibyte` `v0.13.0`, so a host that also uses the kit's newer pieces (an identity-code field, a segmented
choice) carries one copy of it. Nothing this package draws changes: the kit's existing pieces draw what they drew
before.

## v0.7.1

Built on `uibyte` `v0.12.0`, so a host that also uses the kit's newer pieces carries one copy of it. Nothing this
package draws changes: the kit's existing pieces draw what they drew before.

## v0.7.0

A language of one's own: a globe at the foot of the menu, and the choice kept for the person.

### Added

- **A globe at the foot of the menu, above the person's name**, and at the foot of the menu a phone opens. It names
  the language the page speaks in itself and lists every language the app carries, each in its own name, the
  deployment's marked *everyone here* (*visiem šeit*). Picking one changes the page at once, then keeps the choice for
  the person on the server, through the coordinator, so it is the same on every computer they sign in on:

  ```
  PUT /api/configbyte/v1/me/language   {"language": "lv"}
  → 200 {"locale": "lv", "personLocale": "lv", "deploymentLocale": "en"}
  ```

  The answer is what the page goes on with. Picking the language everyone here has is sent by its code like any
  other, and the coordinator keeps nothing of the person's own for it (`"personLocale": null`). A choice that cannot
  be kept, refused, failing or unanswered, puts back the language last kept and says *Changing the language did not
  complete. Try again.* under the globe. When picks cross, the latest decides what the page shows. A coordinator that does not know this request yet answers no
  `deploymentLocale`, so no language is marked, and refuses the change, so every pick is put back and said.
- **`useAdminSession().setLanguage(code)`**, the one place the language is set (`null` clears the person's own), for
  a host that offers the choice elsewhere too.
- **The document's `lang` follows the page's language**, before sign-in and after, so a screen reader reads the words
  in the language they are in.

### Changed

- **`Identity.presentation` carries `personLocale` and `deploymentLocale`** beside `locale`, as `GET /me` answers
  them: the person's own language (`null` when none) and the deployment's. `locale` is the person's own, else the
  deployment's, and is still what the frame speaks.

  ```json
  "presentation": { "displayName": "Kalns", "locale": "lv", "personLocale": "lv", "deploymentLocale": "en" }
  ```

- **Built on `uibyte` `v0.11.1`** (was `v0.10.0`). A host pins the same `uibyte` tag as these screens, so one copy is
  installed: move both pins together, then read the result back with `npm ls uibyte`. The new kit lets a menu open
  upward, sit on the dark menu, span its column and mark an item with a short word; the globe uses all four, and
  nothing else these screens draw changes.

The sign-in page, and the language it keeps in the browser, are unchanged: the globe in the frame never writes that
choice, so on a shared computer the next person's sign-in page does not open in this person's language.

## v0.6.0

Roles, user types and positions may carry names in other languages; the screens read them, and say a clash or a
change of them in plain words.

### Added

- **Names in other languages are read** wherever the membership register answers them: `labels`, a language's code
  and the name in it, beside `name`, on the roles list, the user types list, the chart's positions, and each member's
  roles and user types. The screens still show the name as entered and edit none of these; a Save leaves them as they
  are, and a register that answers no `labels` reads as before.

  ```json
  { "id": "…", "seed": "manager", "name": "Manager", "labels": { "lv": "Vadītājs" }, "description": "…", "permissions": [] }
  ```

- **A name refused because it reads like another's says which one, and in which language.** The register refuses a
  role's or a user type's Save with `409` when another of the same list is already called that name, or already
  reads that way in a language the app speaks. Where the name is how another reads in some language, the screen now
  says so — *«Vadītājs» is how the role «Manager» reads in Latvian.* — working it out from the list it already holds.
  A name another already has as entered, or a list that cannot tell, keeps *Another role is already called «…».* The
  same for user types. In English and Latvian.

### Changed

- **History says a change of a role's or a position's names in other languages as that** — *changed the names of the
  role «Manager» in other languages* — never *renamed the role «Manager» to «Manager»*. The register writes the
  rename line when the name or those names change, so a line whose name stayed (`from` equal to `to` for a role, to
  `name` for a position) is read that way; a real rename reads as before.

## v0.5.0

The same screens, on the newer kit.

### Changed

- **Built on `uibyte` `v0.10.0`** (was `v0.9.0`). A host pins the same `uibyte` tag as these screens, so one copy is
  installed: move both pins together, then read the result back with `npm ls uibyte`. The new kit adds a window for a
  short form over the page, a mark and a closing line on `FindField`'s list, an `OrderableList` row moved by its grip
  alone, and a `Menu` named for what it acts on; all of it is optional, and nothing these screens draw changes.

## v0.4.0

A sign-in that ends while someone works is one page, in place of a failure on every screen that was reading.

### Added

- **When a read is answered `401` while someone is signed in, the whole frame becomes the sign-in page**, saying
  *Your sign-in has ended. Sign in again.*, once, however many reads were out. Every read of these screens counts,
  the configuration download included. A `403` and every other failure stay where they happened; a change answered
  `401` is said in its own form, where what was typed still is. Signing in again with the card comes back to the
  screen that was open.
- **`useAdminSession().signInEnded()`**, for a host whose own screens make their own calls: call it when one of their
  reads is answered `401`, and the same page follows. It does nothing while nobody is signed in.

### Fixed

- **Someone signed in is no longer told *The admin app is not answering* when only the ways to sign in could not be
  read.** They work on, missing only the way's name beside their own; to someone not signed in it is still said, since
  without the ways there is no way in.

## v0.3.0

One sign-in page for every app of a deployment: the ways it offers, by their own names, in the person's language.

### Added

- **`SignInPage`, exported**, so the host's everyday app signs in on the same page as the admin app. It draws and
  calls nothing: the host gives its name, heading, lead, the ways and the languages, and runs the way chosen. With it
  come the helpers that read a `?error=` marker, settle the language before sign-in and carry the signed-out
  sentence across a sign-out, and the ID card's.
- **The ways to sign in come from the deployment** (`GET /login/ways`, which the coordinator must answer): one button
  per way, each carrying the way's own name exactly, in the deployment's order, and a sentence saying what each
  does. A deployment that offers none is told so.
- **A language menu before sign-in.** The page speaks the language chosen on it in this browser, else the browser's
  own, else the deployment's; a choice is kept in this browser.
- **A link to everyday work**, where the deployment names its address: on the sign-in page, on *Nothing here for
  you to configure*, and on the page for an address outside the allowed networks, which takes it from the refusal
  itself (`Link: <…>; rel="related"`) since nothing else answers from there. Only a web address is ever linked.
- **Not a member, said**: a person the sign-in authority knows but who is not a member of the workspace is told to
  ask its administrator for an invitation, whether they came back from the authority or used the card.
- **Signing out says what it did**, including that a company sign-in stays signed in on the computer; a sign-out that
  does not complete is said, and the person stays signed in.
- **The line for an ended sign-in**, *Your sign-in has ended. Sign in again.*, ready for the host to show.

### Changed

- **The sign-in page's heading is *Sign in to the admin app***, and the two pages that close the app (outside the
  allowed networks, a sign-in not strong enough) are drawn in its place, with the language menu. The second offers
  every way the deployment has, not the ID card alone, and *Back*.
- **Who signed in is said with the way's own name** (*signed in with eID*), never the method's code.
- **A failure to say who is signed in is *not answering***, never the sign-in page as if nobody were; *Try again*
  asks for the ways again too. The title is now *The admin app is not answering*.
- **A browser that cannot load the card library** is told the card software is not there, rather than that the
  admin app is not answering.
- Latvian in one voice: formal throughout, *pieslēgšanās* for signing in.
- **Built on `uibyte` `v0.9.0`** (was `v0.8.0`). A host pins the same `uibyte` tag as these screens, so one copy is
  installed: move both pins together, then read the result back with `npm ls uibyte`. The new kit adds a sixth status
  role, `closed`, and no longer means *done* by `ontrack`; nothing these screens draw changes look.

## v0.2.0

The admin app gains History and People & access, its sidebar is grouped, and it says plainly when it is closed to
someone.

### Added

- **History**: one list, newest first, of every change a person made to the workspace's setup, read from the
  membership register and from each service the host names, a page at a time, with nothing kept. A filter per
  stream, a person filter, the day each change happened on, *Show older*, and a sentence naming any service that
  does not answer. The register's lines and every owner's export and import lines are worded here, with the hashes
  that match a file in hand to them; the host words its own services' lines.
- **People & access**, on the membership register: **Users** (the people by what they hold, those signed in and
  given nothing yet, a user type each, roles across the workspace, the Administrator checkbox, taking away all
  access, the day each last signed in), **Roles** (a role's boxes in groups, a restricted field's own box, what a
  ticked field box hands out said before Save, new roles, deleting one) and **User types** (with what the corporate
  login gives). Every refusal in plain words, chosen by the act that was made.
- **Two pages for an admin app closed to someone**: the request came from outside the networks the deployment
  allows, or the sign-in was weaker than it asks for.
- New options for the host: `register`, `roles`, `history` and `words`; and an entry's `group`, `icon` and `locked`.

### Changed

- **The sidebar is grouped**: the shared screens first, then each group the host's screens name.
- **Who sees the frame** is anyone holding a scope the host marks as configuring a section, which is now meant to
  list a section's setup boxes and the administrator's box, not only its import box. A host that keeps listing only
  the import box changes nothing.

## v0.1.0

The first release: the shared screens of a deployment's admin app.

### Added

- **The frame**, on the shared design system's application shell: the deployment's name with the word *admin*
  beside it, the entries this deployment has, who is signed in and signing out. An entry shows when its screen was
  built into the app and the coordinator found its section's owner.
- **The sign-in page**: an ID card, read by the card software on the person's computer, or the provider's own
  sign-in page. A sign-in that came back unfinished says why.
- **Two states with no screen of their own**: someone signed in who configures nothing here is told so plainly, and a
  coordinator that does not answer is reported with *Try again*.
- **Export / Import**: the whole configuration downloaded as one file, and a file previewed, then applied exactly as
  previewed — all of it or none of it — with every outcome said in words.
- The host hands over its product's name, its sections' and parts' words, its Export card's lines and its own admin
  screens, and is told after an import that may have changed something.
- English and Latvian words for everything the screens say.
