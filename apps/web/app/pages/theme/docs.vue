<script setup>
import example from '~/lib/theme/aurora.theme.json'
import { rgb } from "~/lib/theme/file"
useHead({ title: 'Документация по темам · mashiro' })
const sections = {
  start: 'Первая тема', palette: 'Цвета', player: 'Плеер', corners: 'Скругления', layout: 'Панели и кнопки',
  images: 'Фон и GIF', file: 'Формат JSON', sharing: 'Публикация и обмен',
}
const fields = {
  background: 'Фон', surface: 'Панели', raised: 'Карточки', hover: 'Наведение', text: 'Текст',
}
const shapes = { line: 'Линия', arc: 'Дуга', wave: 'Волна', spectrum: 'Спектр' }
const download = 'data:application/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(example, null, 2))
const shape = ref(example.design.shape)
const file = computed(() => JSON.stringify({ ...example, design: { ...example.design, shape: shape.value } }, null, 2))
const copied = ref(false)
async function copy() {
  try {
    await navigator.clipboard.writeText(file.value)
    copied.value = true
  } catch { window.prompt('Скопируйте JSON', file.value) }
}
</script>

<template>
  <main><div class="container-site pb-16">
    <PageHero title="Темы в mashiro" lead="Как настроить оформление в приложении, добавить свои картинки и передать готовую тему другу."/>
    <NuxtLink to="/theme" class="inline-flex items-center gap-2 text-muted hover:text-accent">
      <Icon name="tabler:arrow-left"/> Каталог тем
    </NuxtLink>
    <div class="mt-8 grid items-start gap-8 lg:grid-cols-[235px_minmax(0,1fr)] lg:gap-16">
      <nav aria-label="Разделы документации" class="flex flex-wrap gap-x-4 gap-y-3 text-sm text-muted lg:sticky lg:top-10 lg:flex-col lg:gap-5">
        <strong class="w-full text-base text-white">На этой странице</strong>
        <a v-for="(label,id) in sections" :key="id" :href="'#'+id" class="hover:text-accent">{{ label }}</a>
      </nav>
      <article class="min-w-0 text-muted">
        <div class="frame"><div class="flex flex-wrap items-center gap-5 bg-panel p-5">
          <ThemeScreen :accent="example.accent" :player-height="example.design.layout.player.height" :palette="Object.fromEntries(Object.entries(example.palette).map(([key,color]) => [key, rgb(color)]))" class="max-w-32 rounded-xl"/>
          <div class="grow">
            <h2 class="text-xl font-bold text-white">{{ example.name }}</h2>
            <p class="text-sm">Пример темы со спектром и мятным акцентом</p>
          </div>
          <a :href="download" download="aurora.theme.json" class="inline-flex items-center gap-2 rounded-full bg-white px-5 py-3 text-sm font-bold text-page hover:bg-accent">
            <Icon name="tabler:download"/> Скачать JSON
          </a>
        </div></div>
        <section id="start">
          <h2>Первая тема</h2>
          <ol class="list-decimal space-y-3 pl-5 marker:text-accent">
            <li>Откройте <b>Настройки → Оформление</b> в приложении. Вкладка «Темы» показывает ваши темы и готовые палитры.</li>
            <li>Нажмите <b>«Импортировать»</b> и выберите скачанный файл. Чтобы начать с готовой палитры, выберите её и нажмите «Создать». Появится копия, исходная тема не изменится.</li>
            <li>Измените цвета на вкладке «Цвета», скругления — на вкладке «Текст и размеры», форму шкалы — на вкладке «Плеер». Над настройками виден результат.</li>
            <li>Проверьте читаемость в медиатеке. Изменения сохраняются сразу. Для переноса на другое устройство нажмите «Сохранить в файл».</li>
          </ol>
        </section>
        <section id="palette">
          <h2>Цвета</h2>
          <p>В объекте <code>palette</code> задайте все пять цветов в HEX или RGB. Например, <code>"#0A101D"</code> и <code>[10, 16, 29]</code> задают один и тот же фон.</p>
          <div class="my-5 grid grid-cols-2 gap-3 sm:grid-cols-5">
            <div v-for="(label,key) in fields" :key="key" class="text-sm">
              <div class="mb-2 h-16 rounded-xl border border-white/10" :style="{ background: example.palette[key] }"/>
              <b>{{ label }}</b><div class="font-mono text-xs">{{ key }}</div>
            </div>
          </div>
          <p>Отдельное поле <code>accent</code> задаёт общий акцент приложения в RGB. Если пропустить его, приложение выберет стандартный розовый.</p>
        </section>
        <section id="player">
          <h2>Плеер</h2>
          <p>Высота панели задаётся в <code>design.layout.player.height</code> целым числом от 60 до 140 пикселей. Для компактного вида выберите 60, для обычного — 78.</p>
          <p>Выберите форму шкалы. Значение <code>design.shape</code> изменится и в <a href="#file">примере JSON</a>. Для движения спектра включите анимации в приложении и запустите трек.</p>
          <div class="my-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <button v-for="(label,key) in shapes" :key="key" class="rounded-xl border border-transparent bg-panel p-4 text-sm hover:bg-control aria-pressed:border-accent aria-pressed:text-accent"
              :aria-pressed="shape===key" @click="shape=key; copied=false">
              <svg viewBox="0 0 140 40" class="mb-2 w-full" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round">
                <path v-if="key==='line'" d="M4 20H136"/>
                <path v-else-if="key==='arc'" d="M4 30Q70 -14 136 30"/>
                <path v-else-if="key==='wave'" d="M4 20q11 -26 22 0t22 0t22 0t22 0t22 0t22 0"/>
                <path v-else v-for="(h,i) in [5,8,13,9,16,6,9,4,8,12,16,13,9,5,11,7,3]" :key="i" :d="'M'+(6+8*i)+' '+(20-h)+'v'+2*h"/>
              </svg>
              {{ label }} · {{ key }}
            </button>
          </div>
          <dl>
            <dt>thickness</dt><dd>Толщина линии или ширина столбиков от 1 до 8.</dd>
            <dt>amplitude</dt><dd>Высота изгиба или столбиков от 0 до 7.</dd>
            <dt>waves</dt><dd>Число периодов волны от 1 до 12.</dd>
            <dt>knob_size</dt><dd>Размер бегунка от 0 до 24. Ноль скрывает его.</dd>
            <dt>show_play_icon</dt><dd>Укажите false, чтобы скрыть значок поверх картинки на кнопке.</dd>
            <dt>spectrum_backdrop</dt><dd>Фоновый спектр плеера. Включается значением true независимо от формы шкалы.</dd>
            <dt>rail · progress</dt><dd>Цвета оставшейся и пройденной частей шкалы в RGB.</dd>
            <dt>player · sidebar</dt><dd>Цвета плеера и бокового меню в RGB. Значение null возвращает стандартный цвет.</dd>
          </dl>
        </section>
        <section id="corners">
          <h2>Скругления</h2>
          <p>В <code>design.corners</code> укажите целые числа от 0 до 40. Ноль даёт прямые углы. Видимый радиус ограничен размером элемента.</p>
          <dl>
            <dt>buttons · play</dt><dd>Обычные кнопки и кнопка воспроизведения.</dd>
            <dt>cards · covers</dt><dd>Карточки и обложки треков.</dd>
            <dt>fields · windows</dt><dd>Поля ввода и окна.</dd>
            <dt>rows</dt><dd>Подсветка строк треков и пунктов меню.</dd>
          </dl>
        </section>
        <section id="layout">
          <h2>Панели и кнопки</h2>
          <p>Основные параметры собраны на вкладках «Панели» и «Плеер», остальные — ниже, в блоке «Тонкая настройка». Кнопка «Посмотреть в приложении» покажет тему на настоящих страницах, Esc вернёт вас в настройки. Если вы скрыли шестерёнку, нажмите Ctrl + запятую в основном окне.</p>
          <p>В <code>design.layout</code> находятся <code>sidebar</code>, <code>header</code> и <code>player</code>. В каждом разделе поле <code>panel</code> задаёт отступ плавающей панели (inset, 0–20), скругление (radius, 0–48), непрозрачность (opacity, 0–100), размытие обоев (blur, 0–40), цвет текста (text, RGB), размер (size, 10–24) и шрифт (font). Для размытия загрузите обои и уменьшите непрозрачность.</p>
          <p>Массив <code>items</code> заменяет весь список. Переставляйте записи или используйте стрелки в «Тонкой настройке». У каждой записи есть ключ <code>key</code>, флажок <code>hidden</code> и эффект наведения <code>motion</code>. У пунктов навигации можно менять подпись <code>label</code>, значок <code>glyph</code> и шрифт. Файл пользовательского шрифта остаётся на компьютере.</p>
          <dl>
            <dt>sidebar</dt><dd>Режимы full, icons и hover. В режиме hover настройте раскрытие expand и сворачивание collapse. Логотип и шестерёнку скрывают поля logo и gear. Разделы меню — home, search, wave, liked, collection, library и stats.</dd>
            <dt>header</dt><dd>Для поиска задайте положение position в процентах, width, height, placeholder и эффект typing. При login со значением false останется иконка профиля. В меню доступны разделы боковой панели, settings и logout. Анимации open и close работают отдельно.</dd>
            <dt>player</dt><dd>Перемещайте cover, title, like, dislike, shuffle, prev, play, next, repeat, lyrics, quality, mini, queue, mute и volume. Размеры обложки задают cover_width и cover. В <code>volume.display</code> выберите <code>slider</code> для шкалы, <code>percent</code> для числа или <code>both</code> для обоих элементов. Старое поле <code>percent</code> также поддерживается.</dd>
          </dl>
          <p>Эффекты none, fade, lift, slide и bounce поддерживают длительность ms до 1200. Для своих кадров выберите custom. Например, вставьте в <code>player.like</code> объект <code>{"effect":"custom","ms":320,"frames":[[0,-6,80],[2,1,100]]}</code>. Каждый из 12 возможных кадров задаёт смещение по X и Y от −24 до 24 пикселей и непрозрачность в процентах.</p>
        </section>
        <section id="images">
          <h2>Фон и GIF</h2>
          <p>На вкладке «Фон и значки» выберите широкий фон для библиотеки и мини-плеера. Клиент обрезает края по центру. Начните с видимости 35% и измените <code>design.wallpaper_opacity</code> в пределах от 0 до 100.</p>
          <p>Для кнопки и бегунка подойдут квадратные картинки с прозрачностью. Попробуйте GIF 192 × 192 на 100 кадров. При выключенных анимациях отображается первый кадр.</p>
          <p>Поддерживаются PNG, JPEG, статический WebP и GIF до 8 МиБ каждый. Максимальная сторона — 8192 пикселя, площадь — 16 777 216 пикселей. В GIF допускается до 240 кадров. Их суммарная площадь ограничена 16 777 216 пикселями для фона и 32 000 000 для кнопки или бегунка.</p>
          <p>На вкладке «Фон и значки» выберите эффект и настройте скорость, плотность и видимость. В JSON это <code>design.effects</code>. Поле <code>scene</code> принимает значения none, snow, orbit, petals, rain и fireflies. Флаг <code>animate</code> управляет движением, <code>panels</code> — частицами на панелях, <code>marker</code> — фигурным бегунком. Чтобы вернуть обычную волну, выключите <code>hero</code>.</p>
          <p>При экспорте клиент записывает файлы в <code>images</code> в формате Base64. Поле <code>wallpaper</code> хранит фон, <code>play</code> — картинку кнопки, <code>knob</code> — бегунок прогресса. Используйте <code>logo</code> для логотипа, <code>search</code> для поиска и <code>volume</code> для бегунка громкости. Для пустого поля используйте null.</p>
        </section>
        <section id="file">
          <h2>Формат JSON</h2>
          <p>Сохраните файл в UTF-8 с расширением .json. Укажите название <code>name</code> и палитру <code>palette</code>. Описание <code>description</code> и настройки <code>design</code> можно пропустить. Максимальный размер файла с изображениями — 66 МиБ.</p>
          <div class="mt-5 overflow-hidden rounded-2xl bg-panel">
            <div class="flex flex-wrap justify-between gap-2 border-b border-white/10 px-5 py-4 text-sm">
              <span>aurora.theme.json</span><button class="text-accent" @click="copy">{{ copied ? 'Скопировано' : 'Копировать JSON' }}</button>
            </div>
            <pre class="overflow-auto p-5 text-sm text-white">{{ file }}</pre>
          </div>
        </section>
        <section id="sharing">
          <h2>Публикация и обмен</h2>
          <p>Для передачи темы со скруглениями, картинками и настройками плеера отправьте экспортированный файл. Получатель сможет открыть его кнопкой «Импортировать» в приложении.</p>
          <p>Нажмите «Опубликовать на сайте» в приложении. Браузер заберёт черновик с этого устройства по одноразовой ссылке в течение трёх минут. При необходимости сохраните тему в файл и выберите «Загрузить JSON» в <NuxtLink to="/theme/create">конструкторе</NuxtLink>.</p>
          <p>Проверьте картинки перед публикацией. После нажатия «Опубликовать» тема уходит на проверку. Когда её одобрят, любой посетитель сможет скачать её вместе с картинками. Решение и комментарий видны в блоке «Мои темы» на странице каталога. Копии чужих и встроенных тем не принимаются: измените цвета или картинки. Для каталога общий размер картинок ограничен 8 МиБ.</p>
        </section>
      </article>
    </div></div>
  </main>
</template>

<style scoped>
article { line-height: 1.75; overflow-wrap: anywhere }
section { margin-top: 40px; scroll-margin-top: 24px }
section h2 { font-size: 1.65rem; color: white; font-weight: 700; letter-spacing: -.03em; margin-bottom: 14px }
section a { color: var(--mashiro-accent) }
section p + p { margin-top: 14px }
b, code { color: white }
code, dt { font-size: .9rem; font-family: monospace }
dl { display: grid; grid-template-columns: minmax(0, 1fr) 2.4fr; margin-top: 18px }
dt, dd { border-top: 1px solid #ffffff1a; padding: 12px 0 }
dt { color: white; padding-right: 12px }
@media (max-width: 600px) {
  dl { display: block }
  dd { padding-top: 0; border: 0 }
}
</style>
