{
  lib,
  stdenvNoCC,
  apple-sdk,
  bash,
  coreutils,
  diffutils,
  findutils,
  gitMinimal,
  mold,
}:

let
  inherit (stdenvNoCC.hostPlatform) isDarwin isLinux;
in
stdenvNoCC.mkDerivation {
  pname = "lyren";
  version = "unstable";
  src = lib.fileset.toSource {
    root = ../..;
    fileset = lib.fileset.unions [
      ../../.config.lyr
      (lib.fileset.difference ../../.x ../../.x/nix)
      ../../coda
      ../../lyren
      ../../qy/error/.config.lyr
      ../../tono
      ../../tests/bootstrap/lower.b0
    ];
  };

  strictDeps = true;
  nativeBuildInputs = [ bash ];

  postPatch =
    lib.optionalString isDarwin ''
      substituteInPlace .x/boot.sh \
        --replace-fail '$(/usr/bin/xcrun --sdk macosx --show-sdk-path)' \
          '${apple-sdk}/Platforms/MacOSX.platform/Developer/SDKs/MacOSX.sdk' \
        --replace-fail '/usr/bin/xcrun --sdk macosx --show-sdk-version' 'echo ${apple-sdk.version}' \
        --replace-fail '/usr/bin/shasum -a 256' sha256sum
    ''
    + lib.optionalString isLinux ''
      # The packer and driver pass absolute paths to execve, also on NixOS.
      substituteInPlace .x/native_host.lyr lyren/std/next/host.lyr \
        --replace-fail /usr/bin/env ${coreutils}/bin/env
      substituteInPlace .x/pack.lyr .x/reuse.lyr .x/workspace.lyr \
        --replace-fail /bin/ln ${coreutils}/bin/ln
      substituteInPlace .x/workspace.lyr --replace-fail /bin/cp ${coreutils}/bin/cp
      substituteInPlace .x/reuse.lyr --replace-fail /usr/bin/cmp ${diffutils}/bin/cmp
      substituteInPlace .x/build_steps.lyr lyren/build/native/tools/query.lyr \
        --replace-fail /usr/bin/sha256sum ${coreutils}/bin/sha256sum
      substituteInPlace lyren/build/native/tools/query.lyr \
        --replace-fail /bin/ls ${coreutils}/bin/ls \
        --replace-fail /usr/bin/readlink ${coreutils}/bin/readlink
      substituteInPlace lyren/cli/pool.lyr --replace-fail /usr/bin/nproc ${coreutils}/bin/nproc
      substituteInPlace lyren/editors/system.lyr \
        --replace-fail /usr/bin/printenv ${coreutils}/bin/printenv
      substituteInPlace lyren/build/rules.lyr --replace-fail /usr/bin/git ${gitMinimal}/bin/git
      substituteInPlace lyren/build/budget.lyr \
        --replace-fail /usr/bin/wc ${coreutils}/bin/wc \
        --replace-fail /usr/bin/find ${findutils}/bin/find \
        --replace-fail /usr/bin/xargs ${findutils}/bin/xargs \
        --replace-fail /bin/rm ${coreutils}/bin/rm
    '';

  buildPhase = ''
    runHook preBuild
    export CI=1
    ${lib.optionalString isDarwin "export LYREN_LD=${mold}/bin/ld64.mold"}
    bash .x/boot.sh --jobs "$((NIX_BUILD_CORES > 64 ? 64 : NIX_BUILD_CORES))"
    runHook postBuild
  '';

  installPhase = ''
    runHook preInstall
    mkdir -p "$out/bin" "$out/libexec"
    cp -a "$(dirname "$(cat .work/boot-path)")/workspace-tools" "$out/libexec/lyren"
    ln -s ../libexec/lyren/lyr "$out/bin/lyr"
    runHook postInstall
  '';

  # The driver checks the digests of its sibling executables.
  dontFixup = true;
  doInstallCheck = true;
  installCheckPhase = ''
    runHook preInstallCheck
    mkdir "$TMPDIR/example"
    cp lyren/compiler/examples/next/frames.lyr "$TMPDIR/example/"
    (
      cd "$TMPDIR/example"
      printf 'the frame has 300 bytes\nthe packet is too short\nvalue ()\n' > expected
      "$out/bin/lyr" exec --dialect full frames.lyr > interpreted
      cmp expected interpreted
      echo 'let x := 5' > unit.lyr
      "$out/bin/lyr" check --dialect s0 unit.lyr
      mkdir -p "$TMPDIR/home/.config/nvim"
      HOME="$TMPDIR/home" XDG_CONFIG_HOME="$TMPDIR/home/.config" \
        "$out/bin/lyr" editor list > editors
      grep -Eq '^neovim +yes ' editors
      "$out/bin/lyr" build --dialect full frames.lyr --out frames
      ./frames > compiled
      cmp expected compiled
    )
    runHook postInstallCheck
  '';

  meta = {
    description = "Functional systems language with a native compiler and interpreter";
    homepage = "https://lyren.cc";
    license = lib.licenses.asl20;
    mainProgram = "lyr";
    platforms = [
      "aarch64-darwin"
      "x86_64-linux"
    ];
  };
}
