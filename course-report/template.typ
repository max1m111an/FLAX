/// Heading for structural elements, compliant with GOST 7.32-2019, clause 6.2.1.
/// Centered, preferrably uppercase.
#let struct-heading(body) = {
	show heading: it => align(center, it.body)
	pagebreak(weak: true)
	heading(numbering: none, body)
}

/// Marker placed right after a heading with no body text of its own
/// (e.g. "Ход работы" immediately followed by its first numbered
/// pункт) so that the next heading knows not to add an extra gap or
/// page break before itself. Metadata is invisible and, unlike a
/// heading's own rendered text, never registers as a `par` element,
/// so it can be told apart from ordinary body content reliably.
#let no-gap = [#metadata("no-gap") <gost-no-gap-marker>]

/// Параметры шрифта Times New Roman (доли кегля), нужные, чтобы
/// межстрочный интервал совпадал с Word.
#let tnr-single = 1.15em
#let tnr-cap-height = 0.662em

/// A combination of GOST 7.32-2019 and 2.105-2019.
#let template(
	/// Межстрочный интервал в «строках» Word (ГУАП: 1,5).
	line-spacing: 1.5,
	/// Allowed to be more than 12pt.
	fontsize: 12pt,
	doc,
) = {
	let first-line-indent = 1.25cm
	let leading = line-spacing * tnr-single - tnr-cap-height
	let blank-line = 2 * line-spacing * tnr-single - tnr-cap-height

	// GOST 7.32-2019, clause 6.1.1
	set text(
		font: "Times New Roman",
		size: fontsize,
		lang: "ru",
	)

	// GOST 7.32-2019, clause 6.1.1
	set page(
		paper: "a4",
		margin: (
			top: 2cm,
			bottom: 2cm,
			left: 3cm,
			right: 1.5cm,
		),
	)

	set par(
		leading: leading,
		spacing: leading,
		first-line-indent: (amount: first-line-indent, all: true),
		justify: true,
	)
	
	set block(spacing: leading)

	// Стандартная сквозная нумерация всех разделов
	set heading(
		numbering: "1.1",
		hanging-indent: 0pt,
	)

	// GOST 7.32-2019, clause 6.2.3
	show heading: it => block(sticky: true, {
		h(first-line-indent)
		if it.numbering != none {
			context {
				let nums = counter(heading).get()
				let num = numbering(it.numbering, ..nums)
				
				if num != none and num != [] {
					box(width: calc.max(measure([1]).width + first-line-indent, measure(num).width + 0.25cm), num)
				}
			}
		}
		it.body
	})

	// Все заголовки 1 уровня (=) начинаются с новой страницы.
	let break-level = 1
show heading: it => context {
		let here = it.location()
		let prev = query(selector(heading).or(<gost-no-gap-marker>).before(here, inclusive: false))
		let pars = query(selector(par).before(here, inclusive: false))
		let pos(el) = { let p = el.location().position(); (p.page, p.y) }
		
		let prev-is-heading = prev.len() > 0 and (
			prev.last().func() == metadata
				or pars.len() == 0
				or pos(pars.last()) <= pos(prev.last())
		)
		if prev-is-heading {
			it
		} else {
			v(weak: true, blank-line) + it
		}
	}
	show heading: set block(below: leading)

	show heading: set text(size: fontsize, hyphenate: false)

	set page(
		numbering: "1",
		number-align: center + bottom,
	)

	set outline.entry(fill: repeat[.])
	set outline(title: [СОДЕРЖАНИЕ])

	show outline: it => context {
		set outline(indent: measure("  ").width)
		show linebreak: "."
		show heading: it => struct-heading(it.body)
		it
	}

	set figure.caption(separator: [ – ])
	set figure(gap: leading)
	show figure.caption: set text(hyphenate: false)
	show figure.where(caption: none): set figure(caption: [])
	show figure.where(caption: none): set figure.caption(separator: [])

	show figure: it => {
		it
		v(weak: true, blank-line)
	}

	let in-listing = state("gost-in-listing", false)
	show figure.where(kind: raw): set figure(supplement: [Листинг])
	show figure.where(kind: raw): set block(breakable: true)
	show figure.where(kind: raw): it => {
		context {
			let num = numbering(it.numbering, ..it.counter.at(it.location()))
			let key = label("gost-listing-start-" + num)
			let caption-line(body) = block(
				width: 100%, inset: (bottom: 0.4em),
				align(left, par(first-line-indent: 0pt, justify: false, body)),
			)
			in-listing.update(true)
			table(
				columns: (100%,),
				stroke: none,
				inset: 0pt,
				table.header(repeat: true, context {
					let first = query(key).first().location().page()
					if here().page() == first {
						caption-line[#it.supplement #num#it.caption.separator#it.caption.body]
					} else {
						caption-line[Продолжение листинга #num]
					}
				}),
				table.cell(
					stroke: 0.6pt + black,
					inset: 8pt,
					align(left)[#metadata(none)#key#it.body],
				),
			)
			in-listing.update(false)
		}
		v(weak: true, blank-line)
	}

	show raw.where(block: true): set raw(theme: none)
	show raw.where(block: true): set text(
		font: "Courier New",
		size: 10pt,
		fill: black,
		top-edge: 0.8em,
		bottom-edge: -0.2em,
	)
	show raw.where(block: true): set par(
		leading: 0pt,
		spacing: 0pt,
		first-line-indent: 0pt,
		justify: false,
	)
	show raw.where(block: true): it => context {
		if in-listing.get() {
			it
		} else {
			block(width: 100%, stroke: 0.6pt + black, inset: 8pt, breakable: true, align(left, it))
		}
	}

	show figure.where(kind: table): set figure.caption(position: top)
	show figure.caption.where(kind: table): align.with(left);

	set table(
		inset: leading / 2,
	)

	show figure.where(kind: image): set figure(supplement: [Рисунок])

	show ref: it => {
		let equation-ref(it) = {
			let el = it.element
			link(el.location(), {
				numbering(el.numbering, ..counter(math.equation).at(el.location()))
			})
		}

		if it.element != none and it.element.func() == math.equation {
			equation-ref(it)
		} else {
			it
		}
	}

	set math.equation(
		numbering: "(1)",
	)

	set list(
		marker: ([--], [•]),
	)

	show list: it => context {
		let list-counter = counter("list-counter")

		let marker = it.marker
		if type(marker) == array {
			let i = calc.rem-euclid(list-counter.get().at(0), marker.len())
			marker = marker.at(i)
		} else if type(marker) == function {
			marker = marker(list-counter.get().at(0))
		}
		list-counter.step()
		for item in it.children {
			block({
				h(it.indent)
				marker
				h(it.body-indent)
				item.body
				parbreak()
			})
		}
		list-counter.update(x => x - 1)
	}

let enum-depth = state("enum-depth", 0)

show enum: it => {
  enum-depth.update(d => d + 1)
  let start = if it.start == auto { 1 } else { it.start }
  for (i, item) in it.children.enumerate() {
    let n = if item.number == auto { start + i } else { item.number }
    context {
      let marker = if enum-depth.get() > 1 {
        // Строгий массив из 25 букв по ГОСТ 2.105 (без ё, з, й, о, ч, ъ, ы, ь)
        let letters = ("а", "б", "в", "г", "д", "е", "ж", "и", "к", "л", "м", "н", "п", "р", "с", "т", "у", "ф", "х", "ц", "ш", "щ", "э", "ю", "я")
        letters.at(calc.rem-euclid(n - 1, letters.len())) + ")"
      } else {
        numbering("1)", n)
      }
      // Маркер и отступ 1.25 см перед текстом пункта
      par[#marker#h(1.25cm)#item.body]
    }
  }
  enum-depth.update(d => d - 1)
}
	set footnote.entry(
		indent: first-line-indent,
	)

	show bibliography: it => {
		show heading: align.with(center)
		show block: it => it.body + parbreak()
		it
	}

	doc
}