#!/bin/bash
set -o errexit

TARGET=ghcr.io/tasmoadmin/tasmoadmin
BUILD_REF="${BUILD_REF:=dev}"
BUILD_VERSION="${BUILD_VERSION:=dev}"

main() {
    case $1 in
        "prepare")
            docker_prepare
            ;;
        "build")
            docker_build
            ;;
        "build_amd64")
            docker_build_amd64
            ;;
        "build_arm")
            docker_build_arm
            ;;
        "build_arm64")
            docker_build_arm64
            ;;
        "test")
            docker_test
            ;;
        "test_amd64")
            docker_test_amd64
            ;;
        "test_arm")
            docker_test_arm
            ;;
        "test_arm64")
            docker_test_arm64
            ;;
        "tag")
            docker_tag
            ;;
        "push")
            docker_push
            ;;
        "manifest-list")
            docker_manifest_list
            ;;
        *)
            echo "none of above!"
            exit 1
    esac
}

docker_prepare() {
    echo "DOCKER PREPARE: ensuring buildx is available."
    ensure_buildx
}

docker_build() {
    echo "DOCKER BUILD: Build all docker images."
    docker_build_amd64
    docker_build_arm
    docker_build_arm64
}

docker_build_amd64() {
    echo "DOCKER BUILD: Build amd64."
    docker_build_platform linux/amd64 ${TARGET}:build-alpine-amd64
}

docker_build_arm() {
    echo "DOCKER BUILD: Build arm."
    docker_build_platform linux/arm/v7 ${TARGET}:build-alpine-arm32v7
}

docker_build_arm64()  {
    echo "DOCKER BUILD: Build arm64."
    docker_build_platform linux/arm64 ${TARGET}:build-alpine-arm64v8
}

docker_test() {
    echo "DOCKER TEST: Test all docker images."
    docker_test_amd64
    docker_test_arm
    docker_test_arm64
}

docker_test_amd64() {
    echo "DOCKER TEST: Test amd64."
    docker run -d --rm --name=test-alpine-amd64 ${TARGET}:build-alpine-amd64
    if [ $? -ne 0 ]; then
       echo "DOCKER TEST: FAILED - Docker container failed to start build-alpine-amd64."
       exit 1
    else
       echo "DOCKER TEST: PASSED - Docker container succeeded to start build-alpine-amd64."
    fi

    docker kill test-alpine-amd64
}

docker_test_arm() {
    echo "DOCKER TEST: Test arm."
    docker run -d --rm --name=test-alpine-arm32v7 ${TARGET}:build-alpine-arm32v7
    if [ $? -ne 0 ]; then
       echo "DOCKER TEST: FAILED - Docker container failed to start build-alpine-arm32v7."
       exit 1
    else
       echo "DOCKER TEST: PASSED - Docker container succeeded to start build-alpine-arm32v7."
    fi

    docker kill test-alpine-arm32v7

}

docker_test_arm64() {
    echo "DOCKER TEST: Test arm64."
    docker run -d --rm --name=test-alpine-arm64v8 ${TARGET}:build-alpine-arm64v8
    if [ $? -ne 0 ]; then
       echo "DOCKER TEST: FAILED - Docker container failed to start build-alpine-arm64v8."
       exit 1
    else
       echo "DOCKER TEST: PASSED - Docker container succeeded to start build-alpine-arm64v8."
    fi

    docker kill test-alpine-arm64v8
}

docker_tag() {
    echo "DOCKER TAG: Tag all docker images."
    docker tag $TARGET:build-alpine-amd64 $TARGET:$BUILD_VERSION-alpine-amd64
    docker tag $TARGET:build-alpine-arm32v7 ${TARGET}:${BUILD_VERSION}-alpine-arm32v7
    docker tag $TARGET:build-alpine-arm64v8 $TARGET:$BUILD_VERSION-alpine-arm64v8
}

docker_push() {
    echo "DOCKER PUSH: Push all docker images."
    docker push $TARGET:${BUILD_VERSION}-alpine-amd64
    docker push $TARGET:${BUILD_VERSION}-alpine-arm32v7
    docker push $TARGET:${BUILD_VERSION}-alpine-arm64v8
}

docker_manifest_list() {
    local tags=(--tag "$TARGET:$BUILD_VERSION")
    case $BUILD_VERSION in
        dev) ;;
        *beta*) tags+=(--tag "$TARGET:beta") ;;
        *) tags+=(--tag "$TARGET:latest") ;;
    esac

    echo "DOCKER MANIFEST: Create and push ${tags[*]}."
    # Platform and variant are read from each pushed image
    docker buildx imagetools create "${tags[@]}" \
        "$TARGET:$BUILD_VERSION-alpine-amd64" \
        "$TARGET:$BUILD_VERSION-alpine-arm32v7" \
        "$TARGET:$BUILD_VERSION-alpine-arm64v8"
}

docker_build_platform() {
    local platform="$1"
    local tag="$2"

    ensure_buildx

    docker buildx build --progress=plain --load --platform "${platform}" \
        --build-arg BUILD_REF="${BUILD_REF}" \
        --build-arg BUILD_DATE="$(date +"%Y-%m-%dT%H:%M:%SZ")" \
        --build-arg BUILD_VERSION="${BUILD_VERSION}" \
        --file ./.docker/Dockerfile.alpine-tmpl \
        --tag "${tag}" .
}

ensure_buildx() {
    docker buildx inspect >/dev/null 2>&1 || docker buildx create --use --name tasmoadmin-builder >/dev/null
}

main $1
