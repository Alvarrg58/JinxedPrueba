#!/usr/bin/env python3
"""Convierte el banco de respuestas en data/bank.json para el servidor.

Uso:
  python3 tools/export_bank.py banco.xlsx            # Excel descargado de la hoja «Banco de respuestas»
  python3 tools/export_bank.py banco.xlsx -o otra/ruta/bank.json

Formato esperado del Excel (el de la hoja compartida): una pestaña por categoría
(la pestaña «Índice» se ignora); dentro, cada consigna empieza con una fila
«Consigna N: texto», luego la cabecera Respuesta | Rareza | Alias y las respuestas.
Los alias van separados por «; ».

Necesita openpyxl (pip install openpyxl).
"""
import argparse
import json
import re
import sys
from pathlib import Path

RAREZAS = ['Común', 'Poco común', 'Rara', 'Épica', 'Primordial']
SALTAR = {'Índice', 'Indice'}


def slug(texto):
    import unicodedata
    t = unicodedata.normalize('NFD', texto.lower())
    t = ''.join(c for c in t if unicodedata.category(c) != 'Mn')
    return re.sub(r'[^a-z0-9]+', '-', t).strip('-')


def leer_xlsx(ruta):
    import openpyxl
    wb = openpyxl.load_workbook(ruta, read_only=True, data_only=True)
    categorias = []
    avisos = []
    for ws in wb.worksheets:
        if ws.title.strip() in SALTAR:
            continue
        consignas = []
        actual = None
        for fila in ws.iter_rows(values_only=True):
            a = (str(fila[0]).strip() if fila and fila[0] is not None else '')
            b = (str(fila[1]).strip() if len(fila) > 1 and fila[1] is not None else '')
            c = (str(fila[2]).strip() if len(fila) > 2 and fila[2] is not None else '')
            if not a:
                continue
            m = re.match(r'^Consigna\s+(\d+)\s*:\s*(.+)$', a)
            if m:
                actual = {'n': int(m.group(1)), 'text': m.group(2).strip(), 'answers': []}
                consignas.append(actual)
                continue
            if a == 'Respuesta' and b == 'Rareza':
                continue
            if actual is None:
                continue
            if b not in RAREZAS:
                avisos.append(f'{ws.title} · consigna {actual["n"]}: rareza desconocida «{b}» en «{a}»')
                continue
            alias = [x.strip() for x in c.split(';') if x.strip()] if c else []
            actual['answers'].append({'a': a, 'r': RAREZAS.index(b), **({'al': alias} if alias else {})})
        if consignas:
            categorias.append({'id': slug(ws.title), 'name': ws.title.strip(), 'prompts': consignas})
    return categorias, avisos


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('xlsx', help='Excel descargado de la hoja del banco')
    ap.add_argument('-o', '--salida', default=str(Path(__file__).resolve().parent.parent / 'data' / 'bank.json'))
    args = ap.parse_args()

    categorias, avisos = leer_xlsx(args.xlsx)
    if not categorias:
        sys.exit('No se ha encontrado ninguna categoría con consignas. ¿Es el Excel correcto?')
    for aviso in avisos:
        print('Aviso:', aviso, file=sys.stderr)

    Path(args.salida).parent.mkdir(parents=True, exist_ok=True)
    with open(args.salida, 'w', encoding='utf-8') as f:
        json.dump({'version': 1, 'categories': categorias}, f, ensure_ascii=False, separators=(',', ':'))

    total = 0
    for cat in categorias:
        n = sum(len(p['answers']) for p in cat['prompts'])
        total += n
        print(f'{cat["name"]:<18} {len(cat["prompts"]):>3} consignas {n:>6} respuestas')
    print(f'Total: {total} respuestas → {args.salida}')


if __name__ == '__main__':
    main()
