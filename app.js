const modal = document.getElementById('createModal');
const createButton = document.getElementById('createLinkButton');
const closeButton = document.getElementById('closeModal');
const form = document.getElementById('createForm');
const titleInput = document.getElementById('titleInput');
const toast = document.getElementById('toast');
const searchInput = document.getElementById('searchInput');
const sidebar = document.querySelector('.sidebar');

function openModal() {
  modal.classList.add('open');
  modal.setAttribute('aria-hidden', 'false');
  setTimeout(() => titleInput.focus(), 100);
}

function closeModal() {
  modal.classList.remove('open');
  modal.setAttribute('aria-hidden', 'true');
}

createButton.addEventListener('click', openModal);
closeButton.addEventListener('click', closeModal);
modal.addEventListener('click', (event) => {
  if (event.target === modal) closeModal();
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') closeModal();
});

searchInput.addEventListener('input', () => {
  const query = searchInput.value.toLowerCase().trim();
  document.querySelectorAll('.link-row').forEach((row) => {
    row.style.display = row.dataset.title.toLowerCase().includes(query) ? 'grid' : 'none';
  });
});

document.querySelectorAll('.nav-item[data-view]').forEach((item) => {
  item.addEventListener('click', () => {
    document.querySelectorAll('.nav-item[data-view]').forEach((navItem) => navItem.classList.remove('active'));
    item.classList.add('active');
    sidebar.classList.remove('open');
  });
});

document.querySelector('.mobile-menu').addEventListener('click', () => sidebar.classList.toggle('open'));

const filterButton = document.getElementById('filterButton');
const filterPopover = document.getElementById('filterPopover');

filterButton.addEventListener('click', (event) => {
  event.stopPropagation();
  filterPopover.classList.toggle('open');
  filterPopover.setAttribute('aria-hidden', filterPopover.classList.contains('open') ? 'false' : 'true');
});

filterPopover.querySelectorAll('button').forEach((button) => {
  button.addEventListener('click', () => {
    filterPopover.querySelectorAll('button').forEach((item) => item.classList.remove('selected'));
    button.classList.add('selected');
    const filter = button.dataset.filter;
    document.querySelectorAll('.link-row').forEach((row) => {
      const status = row.querySelector('.status').textContent.toLowerCase();
      row.style.display = filter === 'all' || status === filter ? 'grid' : 'none';
    });
    filterPopover.classList.remove('open');
  });
});

document.addEventListener('click', () => filterPopover.classList.remove('open'));

document.querySelectorAll('.copy-button').forEach((button) => {
  button.addEventListener('click', () => {
    const link = button.closest('.link-row').querySelector('.meta span:first-child').textContent;
    if (navigator.clipboard) navigator.clipboard.writeText('https://' + link);
    toast.querySelector('span').textContent = 'Link copied';
    toast.classList.add('show');
    setTimeout(() => toast.classList.remove('show'), 1800);
  });
});

form.addEventListener('submit', (event) => {
  event.preventDefault();
  const title = titleInput.value.trim();
  closeModal();
  form.reset();
  toast.querySelector('span').textContent = title ? '"' + title + '" created' : 'Link created';
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), 2600);
});

if (window.lucide) lucide.createIcons();
