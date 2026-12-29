"""The base colours of bake.py, for quick pictures without baking."""
import re


def paints():
    text = open(__file__.replace('bake_names.py', 'bake.py')).read()
    text = text[text.index('M = {'):text.index('FRESH')]
    return {m[0]: tuple(float(v) for v in m[1].split(',')) for m in re.findall(r"'(\w+)': \(\(([^)]*)\)", text)}
