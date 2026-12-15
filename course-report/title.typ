// Заполняемые поля официального бланка ГУАП.
#let department = [КАФЕДРА № 41]
#let position = [Ассистент]
#let supervisor = [Н. И. Мирошниченко]
#let topic = [Пользовательский интерфейс редактора конечных автоматов FLAX]
#let discipline = [Проектирование информационных систем]
#let group = [4316]
#let student = [П. А. Басенков]
#let city-year = [Санкт-Петербург 2026]

#set page(paper: "a4", margin: 0pt, numbering: none)
#set text(font: "Times New Roman", lang: "ru")
#place(top + left, image("./images/title.svg", width: 100%))
#place(top + left, dx: 55pt, dy: 136.82pt, block(width: 542.17pt, align(center, text(size: 12.0pt, department))))
#place(top + left, dx: 139.94pt, dy: 271.97pt, text(size: 12.0pt, position))
#place(top + left, dx: 436.39pt, dy: 271.97pt, text(size: 12.0pt, supervisor))
#place(top + left, dx: 55pt, dy: 416.23pt, block(width: 541.92pt, align(center, text(size: 14.0pt, topic))))
#place(top + left, dx: 55pt, dy: 488.11pt, block(width: 542.01pt, align(center, text(size: 14.0pt, discipline))))
#place(top + left, dx: 224.81pt, dy: 611.02pt, text(size: 12.0pt, group))
#place(top + left, dx: 463.30pt, dy: 611.02pt, text(size: 12.0pt, student))
#place(top + left, dx: 55pt, dy: 717.94pt, block(width: 542.20pt, align(center, text(size: 12.0pt, city-year))))
#box()
