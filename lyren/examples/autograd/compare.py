"""compare.py PROGRAM DIRECTORY EPOCHS

Train the network of train.lyr with another library and print the same
columns. PROGRAM is mlx, torch-mps, torch-cpu or torch-f64. The last one is
the reference for the loss, not for the time.
"""
import pathlib
import sys
import time

import numpy as np

BATCH, INPUTS, HIDDEN, CLASSES, RATE = 128, 784, 1024, 10, 0.1


def load(directory):
    path = pathlib.Path(directory)
    images = {
        name: np.fromfile(path / f"{name}_images.u8", np.uint8).reshape(-1, INPUTS)
        for name in ("train", "test")
    }
    labels = {
        name: np.fromfile(path / f"{name}_labels.u8", np.uint8).astype(np.int32)
        for name in ("train", "test")
    }
    order = np.fromfile(path / "order.u32", "<u4").astype(np.int32)
    w = np.fromfile(path / "w.f32", "<f4").reshape(HIDDEN, INPUTS)
    v = np.fromfile(path / "v.f32", "<f4").reshape(CLASSES, HIDDEN)
    zeros = np.zeros(HIDDEN, np.float32), np.zeros(CLASSES, np.float32)
    return images, labels, order, [w, zeros[0], v, zeros[1]]


def with_mlx(images, labels, weights):
    import mlx.core as mx
    import mlx.nn as nn

    pixels, marks = mx.array(images["train"]), mx.array(labels["train"])
    tests, answers = mx.array(images["test"]), mx.array(labels["test"])
    state = [mx.array(p) for p in weights]

    def scores(p, x):
        return nn.relu(x @ p[0].T + p[1]) @ p[2].T + p[3]

    def loss(p, x, y):
        return nn.losses.cross_entropy(scores(p, x), y, reduction="mean")

    @mx.compile
    def step(p, pixels, marks, chosen):
        x = pixels[chosen].astype(mx.float32) / 255
        value, slopes = mx.value_and_grad(loss)(p, x, marks[chosen])
        return value, [a - RATE * slope for a, slope in zip(p, slopes)]

    def epoch(batches):
        losses = []
        for chosen in mx.array(batches):
            value, state[:] = step(state, pixels, marks, chosen)
            mx.async_eval(value, state)
            losses.append(value)
        mx.eval(losses, state)
        return losses

    def correct():
        best = mx.argmax(scores(state, tests.astype(mx.float32) / 255), axis=1)
        return mx.sum(best == answers).item()

    mx.eval(pixels, marks, tests, answers, state)
    return epoch, correct


def with_torch(images, labels, weights, device, kind):
    import torch
    from torch.nn.functional import cross_entropy, linear, relu

    def move(x):
        return torch.from_numpy(x).to(device)

    pixels, marks = move(images["train"]), move(labels["train"]).long()
    tests, answers = move(images["test"]), move(labels["test"]).long()
    w, b, v, c = (move(p).to(kind).requires_grad_() for p in weights)
    descent = torch.optim.SGD([w, b, v, c], lr=RATE)

    def scores(x):
        return linear(relu(linear(x, w, b)), v, c)

    def epoch(batches):
        losses = []
        for chosen in move(batches):
            x = pixels[chosen].to(kind) / 255
            loss = cross_entropy(scores(x), marks[chosen])
            descent.zero_grad()
            loss.backward()
            descent.step()
            losses.append(loss.detach())
        return torch.stack(losses).tolist()

    def correct():
        with torch.no_grad():
            best = scores(tests.to(kind) / 255).argmax(1)
            return (best == answers).sum().item()

    return epoch, correct


def main(program, directory, epochs):
    images, labels, order, weights = load(directory)
    if program == "mlx":
        epoch, correct = with_mlx(images, labels, weights)
    else:
        import torch

        kind = torch.float64 if program == "torch-f64" else torch.float32
        device = "mps" if program == "torch-mps" else "cpu"
        epoch, correct = with_torch(images, labels, weights, device, kind)
    count = len(labels["train"])
    steps = count // BATCH
    for i in range(int(epochs)):
        batches = order[i * count :][: steps * BATCH].reshape(steps, BATCH)
        start = time.perf_counter()
        losses = [float(x) for x in epoch(batches)]
        spent = (time.perf_counter() - start) * 1000
        print(i + 1, round(spent), 0, np.mean(losses), correct(), flush=True)


main(*sys.argv[1:])
