import { memo, useState } from 'react'
import { ArrowUp, ArrowUpRight, Check, Plus } from 'lucide-react'
import { flavors } from './flavors'
import type { Preset } from './Mixer'
import { Lineup } from './scene/Lineup'
import './catalog.css'

const profiles = [
  ['Резкая кислинка лайма и сухое послевкусие цедры.', 'Подавай с колотым льдом и свежей мятой.'],
  ['Сочный красный апельсин с лёгкой горчинкой грейпфрута.', 'Добавь крупный кубик льда и веточку розмарина.'],
  ['Сначала малина, затем терпкая чёрная смородина.', 'Замени лёд горстью замороженных ягод.'],
]

const questions = [
  ['Что означает ZERO?', 'В каждом вкусе 0 г сахара и 0 мг кофеина. Энергетическая ценность одной банки — 10 ккал.'],
  ['Чем отличаются три вкуса?', 'У лайма самый кислый вкус, у красного апельсина заметнее горчинка, а у ягодного микса более мягкое послевкусие. Объём и пищевая ценность одинаковые.'],
  ['Можно собрать набор из одного вкуса?', 'Да. В конфигураторе выбери 6 или 12 банок. Уменьши количество остальных вкусов до нуля и заполни свободные места любимым вкусом.'],
  ['Где купить VOLT // ZERO?', 'VOLT // ZERO — вымышленный напиток для портфолио веб-разработчика. Здесь можно рассмотреть банку, налить газировку и собрать виртуальный набор. Продажи и доставки нет.'],
]

function Formula() {
  const [perCan, setPerCan] = useState(true)
  const facts = [
    ['Энергетическая ценность', perCan ? '10 ккал' : '≈ 3 ккал'],
    ['Сахар', '0 г'], ['Кофеин', '0 мг'], ['Электролиты', 'Na + K'], ['Витамины', 'B6 + B12'],
  ]
  return (
    <section id="formula" className="spread formula">
      <div>
        <h2>Что внутри</h2>
        <p>Газированная вода, регулятор кислотности, ароматизаторы, соли натрия и калия, витамины B6 и B12.</p>
      </div>
      <div>
        <div className="basis-toggle" role="group" aria-label="Порция">
          <button onClick={()=>setPerCan(true)} aria-pressed={perCan}>На банку 330 мл</button>
          <button onClick={()=>setPerCan(false)} aria-pressed={!perCan}>На 100 мл</button>
        </div>
        <dl aria-live="polite">
          {facts.map(([name,value])=><div key={name}><dt>{name}</dt><dd>{value}</dd></div>)}
        </dl>
      </div>
    </section>
  )
}

type Open = (preset: Preset) => void
function Packs({open}: {open: Open}) {
  const [size,setSize] = useState(6)
  const recipes = [
    { name:'Все поровну', mix:[2,2,2] },
    { name:'Больше цитруса', mix:[3,2,1] },
    { name:'Ягодный акцент', mix:[1,1,4] },
  ]
  return (
    <section id="packs" className="spread packs">
      <div>
        <h2>Свой дроп</h2>
        <p>Начни с готового микса или распредели банки по своему вкусу.</p>
        <div className="sizes" role="group" aria-label="Размер набора">
          {[6,12].map(n=><button key={n} onClick={()=>setSize(n)} aria-pressed={size===n}>{n} банок</button>)}
        </div>
        <div className="legend" aria-hidden>
          {['Лайм','Апельсин','Ягоды'].map((name,i)=>
            <span key={name}><i style={{background:flavors[i].color}}/>{name}</span>
          )}
        </div>
      </div>
      <div>
        {recipes.map(({name,mix})=>{
          const counts = mix.map(n=>n*size/6)
          return <button key={name} className="recipe" onClick={()=>open({ size, mix:counts })}>
            <span>{name}</span>
            <span className="bars">
              {flavors.map((f,i)=><span key={f.name} style={{background:f.color,flex:counts[i]}}>
                <span className="sr-only">{f.title} </span>{counts[i]}
              </span>)}
            </span>
            <ArrowUpRight/>
          </button>
        })}
        <button className="solid" onClick={()=>open({ size, mix:[0,0,0] })}>Собрать с нуля <Plus size={18}/></button>
      </div>
    </section>
  )
}

type Props = { index:number; select:(i:number)=>void; open:Open }
export const Catalog = memo(function Catalog({index,select,open}: Props) {
  return (
    <div className="catalog">
      <section id="flavors" tabIndex={-1}>
        <nav aria-label="Разделы сайта">
          <a href="#story" className="logo">VOLT<span>//</span>ZERO</a>
          <a href="#formula">Состав</a><a href="#packs">Наборы</a><a href="#answers">Вопросы</a>
        </nav>
        <div className="flavor-grid">
          <h2>Три вкуса</h2>
          <Lineup index={index} select={select} />
          <div className="profiles">
            {flavors.map((f,i) => (
              <div key={f.code}>
                <button aria-pressed={i===index} onClick={()=>select(i)}>
                  <span>{f.title}</span>{i===index ? <Check/> : <Plus/>}
                </button>
                {i===index && <p aria-live="polite">{profiles[i].join(' ')}</p>}
              </div>
            ))}
          </div>
        </div>
      </section>
      <Formula />
      <Packs open={open}/>
      <section className="spread answers" id="answers">
        <h2>Вопросы</h2>
        <div>
          {questions.map(([q,a])=><details key={q}>
            <summary>{q}<Plus aria-hidden/></summary><p>{a}</p>
          </details>)}
        </div>
      </section>
      <footer>
        <a className="logo" href="#story">VOLT<span>//</span>ZERO</a>
        <p>Некоммерческий проект для портфолио</p>
        <a href="https://github.com/Patr1k66/volt-zero">Код проекта <ArrowUpRight size={17}/></a>
        <a href="#story">Наверх <ArrowUp size={17}/></a>
      </footer>
    </div>
  )
})
