import './front.css'
import { latest, renderUpdates } from './updates'
import { renderBook } from './book'
import { bookHash } from './book-filter'
import { mountJourney } from './journey'

const homeTitle = document.title
const landing = document.getElementById('landing')!
const journey = document.getElementById('journey')!
const updates = document.getElementById('updates')!
const archive = document.getElementById('archive')!
const header = document.querySelector<HTMLElement>('.masthead')!
const menu = document.getElementById('menu-toggle')!
const search = document.querySelector<HTMLInputElement>('#site-search input')!

const teaser = document.querySelector<HTMLAnchorElement>('#latest-update')!
teaser.hash = 'updates/' + latest.version
teaser.querySelector('strong')!.textContent = latest.version + '　' + latest.title

function reflectQuery() {
  search.value = archive.querySelector<HTMLInputElement>('input[type="search"]')?.value ?? ''
}

function openMenu(open: boolean) {
  header.classList.toggle('menu-open', open)
  menu.setAttribute('aria-expanded', String(open))
}

function showPage() {
  openMenu(false)
  const book = /^#book(?:[/?]|$)/.test(location.hash)
  const notes = /^#updates(?:\/|$)/.test(location.hash)
  updates.hidden = !notes
  landing.hidden = book || notes
  archive.hidden = !book
  const current = book ? '#book' : notes ? '#updates' : location.hash
  header.querySelectorAll<HTMLAnchorElement>('a').forEach(link => {
    if (link.hash === current) link.setAttribute('aria-current', 'location')
    else link.removeAttribute('aria-current')
  })
  if (book) {
    renderBook(archive)
    reflectQuery()
    return
  }
  search.value = ''
  if (notes) return renderUpdates(updates)
  document.title = homeTitle
  if (!journey.hasChildNodes()) mountJourney(journey)
  // 從圖鑑回到首頁時，瀏覽器先前嘗試定位的章節仍在隱藏狀態。
  if (current) (document.getElementById(current.slice(1)) ?? landing).scrollIntoView()
}

archive.addEventListener('input', event => {
  if (!(event instanceof InputEvent && event.isComposing)) reflectQuery()
})
archive.addEventListener('compositionend', reflectQuery)
menu.addEventListener('click', () => openMenu(menu.getAttribute('aria-expanded') !== 'true'))
header.addEventListener('click', event => {
  if (event.target instanceof Element && event.target.closest('a')) openMenu(false)
})
document.addEventListener('pointerdown', event => {
  if (event.target instanceof Node && !header.contains(event.target)) openMenu(false)
})
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {
    openMenu(false)
    menu.focus()
  }
})
search.form!.addEventListener('submit', event => {
  event.preventDefault()
  search.blur()
  const hash = bookHash(undefined, { q: search.value.trim() })
  if (location.hash === hash) showPage()
  else location.hash = hash
})
window.addEventListener('hashchange', showPage)
showPage()
