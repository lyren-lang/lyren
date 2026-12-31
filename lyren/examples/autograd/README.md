# Train an image classifier

[train.lyr](train.lyr) learns to name the images of MNIST or Fashion-MNIST with
[autograd](../../std/autograd/README.md), on the CPU or on an Apple GPU. The same
training in MLX and PyTorch shows how fast and how exact it is.

The network has 784 inputs, one hidden layer of 1,024 with `relu` and 10 classes,
with a bias in both layers. It descends the mean cross entropy of 128 images at a
time at a rate of 0.1, for 468 steps in an epoch. The last 96 images of each epoch
stay out.

| File | What it holds |
| --- | --- |
| [prepare.py](prepare.py) | Writes the images, the first weights and the order of the batches as plain bytes |
| [train.lyr](train.lyr) | Records the network once and replays it for each batch |
| [compare.py](compare.py) | The same training with MLX or PyTorch, on the same files |

## Get the data

The repository holds no images. Download them from Hugging Face into `.work`, which
Git ignores, and do not commit them. Both sets have the MIT license, and the commands
name a fixed revision of each.

| Set | Images | Download |
| --- | --- | ---: |
| [MNIST](https://huggingface.co/datasets/ylecun/mnist) | Handwritten digits | 18 MB |
| [Fashion-MNIST](https://huggingface.co/datasets/zalando-datasets/fashion_mnist) | Clothes | 36 MB |

This needs Python 3.12. Run it at the root of the checkout:

```sh
work=$(mktemp -d .work/digits.XXXXXXXX)
python3.12 -m venv "$work/venv"
"$work/venv/bin/pip" install mlx==0.33.0 torch==2.16.0 numpy==2.6.0 \
  pyarrow==27.0.0 pillow==13.0.0
get() {  # get NAME REPOSITORY REVISION DIRECTORY
  mkdir "$work/$1"
  for part in train test; do
    curl -fsSL -o "$work/$1/$part.parquet" \
      "https://huggingface.co/datasets/$2/resolve/$3/$4/$part-00000-of-00001.parquet"
  done
  "$work/venv/bin/python" lyren/examples/autograd/prepare.py \
    "$work/$1/train.parquet" "$work/$1/test.parquet" "$work/$1/plain" 5
}
get mnist ylecun/mnist 77f3279092a1c1579b2250db8eafed0ad422088c mnist
get fashion zalando-datasets/fashion_mnist \
  531be5e2ccc9dba0c201ad3ae567a4f3d16ecdd2 fashion_mnist
```

The last argument of `prepare.py` is the number of epochs to draw an order for. A
longer training needs a larger one.

## Try it

This needs Apple silicon and the Xcode command line tools. Boot first, then go on in
the same shell:

```sh
LYREN_LD="$PWD/lyren/std/linalg/darwin/ld.sh" "$(cat .work/boot-path)" build \
  --dialect full lyren/examples/autograd/train.lyr --out "$work/train"
"$work/train" metal "$work/mnist/plain" 5
"$work/venv/bin/python" lyren/examples/autograd/compare.py mlx "$work/mnist/plain" 5
```

Each line gives the epoch, the milliseconds of training, those of them spent on
reading batches, the mean loss and how many of the 10,000 test images are right.
The test is not part of the time. The other devices of `train` are `accelerate` and
`host`. The other programs of `compare.py` are `torch-mps`, `torch-cpu` and
`torch-f64`.

For Fashion-MNIST give `"$work/fashion/plain"` instead.

## Accuracy

All programs reach the same accuracy. These are the right answers among 10,000 after
five epochs, and how far the mean loss of an epoch is from the same training in
`f64`, relative to it. Three runs of a program gave the same answers.

| Program | MNIST | Loss, epoch 1 | Loss, epoch 5 | Fashion-MNIST | Loss, epoch 1 | Loss, epoch 5 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Lyren, Metal | 9,577 | 7e-9 | 2e-5 | 8,567 | 6e-8 | 2e-5 |
| Lyren, Accelerate | 9,578 | 3e-8 | 2e-5 | 8,563 | 3e-8 | 1e-4 |
| MLX | 9,577 | 1e-7 | 2e-5 | 8,570 | 2e-5 | 2e-4 |
| PyTorch, MPS | 9,576 | 3e-9 | 5e-5 | 8,564 | 3e-5 | 1e-4 |
| PyTorch, CPU | 9,575 | 2e-8 | 9e-6 | 8,559 | 6e-6 | 2e-5 |
| PyTorch, CPU, `f64` | 9,577 | | | 8,570 | | |

Rounding moves the weights a little at each step, and later steps enlarge that. So
the distances grow with the epochs, and their order says little about a library.

## Speed

On the same GPU, Lyren takes about three times as long as MLX and PyTorch, and about
six times when other programs keep the Mac busy. On the CPU it takes 1.2 to 1.7 times
as long as PyTorch.

These are milliseconds for one epoch of Fashion-MNIST, as the median and [min, max] of
the epochs 2 to 5 in three runs. The programs ran one at a time in a rotating order on
2027-01-01, on an Apple M3 Pro with 18 GPU cores and macOS 26.7.5. Other work shared
the Mac.

| Program | 128 images in a batch | 1,024 images in a batch |
| --- | ---: | ---: |
| MLX | 105 [103, 106] | 66 [65, 66] |
| PyTorch, MPS | 116 [115, 120] | 69 [68, 69] |
| Lyren, Metal | 680 [350, 698] | 368 [263, 493] |
| Lyren, Metal, an earlier session | 353 [347, 363] | 182 [175, 192] |
| PyTorch, CPU | 332 [329, 388] | 209 [203, 212] |
| Lyren, Accelerate | 404 [401, 407] | 348 [345, 355] |

For the second column set `batch` and `BATCH` to 1,024 in both programs, and `trial`
to 250. With 1,000 test images at once the program would leave the
[heap of 256 MiB](../../../.x/bench/autograd.md#training-on-the-gpu).

Between the sessions the median of Lyren with Metal doubled, while MLX and PyTorch on the
GPU stayed within 2%. An older build of Lyren was as slow in the second one. So on a busy
Mac `accelerate` can be the faster device.

In the faster session a step with 128 images took 754 µs. An adapter with clocks in it
told where they go:

- **The GPU works for 380 µs.** All of MLX's step takes 224 µs.
- **Waiting costs 260 µs more.** Every replay waits for the GPU, while MLX and PyTorch
  queue the next step. With a wait after every step they took 183 and 229 ms for an
  epoch instead of 105 and 116. The GPU may also run slower after each pause, which
  would explain the slower session. That is a guess, since nothing here measured its
  clock.
- **Reading a batch takes 120 µs.** The CPU looks up each pixel. The other programs keep
  the images on the GPU.

On the CPU a step takes 863 µs, of which 120 µs go to reading the batch. About a third of
the time goes to the products, for which PyTorch uses Accelerate too.
