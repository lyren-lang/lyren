"""prepare.py TRAIN.parquet TEST.parquet DIRECTORY EPOCHS

Write the images, the first weights and the order of the batches as plain
bytes, so that every program starts from the same numbers.
"""
import io
import pathlib
import sys

import numpy as np
import pyarrow.parquet as parquet
from PIL import Image

INPUTS, HIDDEN, CLASSES = 784, 1024, 10


def save(path, out, name):
    table = parquet.read_table(path)
    images = [
        np.asarray(Image.open(io.BytesIO(row["bytes"])).convert("L"), np.uint8)
        for row in table["image"].to_pylist()
    ]
    np.stack(images).tofile(out / f"{name}_images.u8")
    np.asarray(table["label"].to_pylist(), np.uint8).tofile(out / f"{name}_labels.u8")
    return len(images)


def main(train, test, directory, epochs):
    out = pathlib.Path(directory)
    out.mkdir(parents=True, exist_ok=True)
    count = save(train, out, "train")
    save(test, out, "test")
    draw = np.random.default_rng(7)
    order = [draw.permutation(count) for _ in range(int(epochs))]
    np.concatenate(order).astype("<u4").tofile(out / "order.u32")
    for name, rows, cols in ("w", HIDDEN, INPUTS), ("v", CLASSES, HIDDEN):
        edge = 1 / np.sqrt(cols)
        weights = draw.uniform(-edge, edge, (rows, cols))
        weights.astype("<f4").tofile(out / f"{name}.f32")


main(*sys.argv[1:])
