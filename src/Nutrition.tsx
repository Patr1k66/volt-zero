import { useState } from 'react'
import { ChevronDown } from 'lucide-react'

const facts = [
  ['Объём', '330 мл'],
  ['Энергия', '10 ккал'],
  ['Сахар', '0 г'],
  ['Кофеин', '0 мг'],
]
const heights = [10,14,16,24,28,30,31,37,43,51,60,63,64,69,75,78,78,79,85,90,94,97,100]

export function Nutrition({ visible }: { visible: boolean }) {
  const [table,setTable] = useState(false)
  return (
    <section className={'nutrition'+(visible ? ' visible' : '')} inert={!visible} aria-label="Состав">
      <div className="facts-left">
        <article className="pane wide">
          <div className="card-title">Витамины</div>
          <strong>B6 + B12</strong>
          <div className="balance">Электролиты <b>Na + K</b></div>
        </article>
        <article className="pane">
          <div className="card-title">Сахар</div>
          <strong>0 <small>г</small></strong>
        </article>
        <article className="pane">
          <div className="card-title">Энергия</div>
          <strong>10 <small>ккал</small></strong>
        </article>
      </div>
      <div className="facts-right">
        <article className="pane hydration">
          <div className="flex items-center justify-between"><span>Гидратация</span><span className="accent">330 мл</span></div>
          <div aria-hidden className="graph">
            {heights.map((height,i)=><i key={i} style={{height:height+'%', transitionDelay:i*25+'ms'}} />)}
          </div>
          <div className="axis"><span>0</span><span>165</span><span>330 мл</span></div>
        </article>
        <article className={'pane table-pane'+(table?' expanded':'')}>
          <button className="table-toggle" onClick={()=>setTable(!table)} aria-expanded={table}>
            Пищевая ценность <ChevronDown size={16}/>
          </button>
          <table>
            <caption>Пищевая ценность на банку</caption>
            <tbody>{facts.map(([name,value])=>
              <tr key={name}><th scope="row">{name}</th><td>{value}</td></tr>
            )}</tbody>
          </table>
        </article>
      </div>
    </section>
  )
}
