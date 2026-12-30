#!/usr/bin/env bash
# The issues connection excludes pull requests. Keep labels for the dashboard
# independent of the hand-maintained links to cases, rules and work areas.
set -euo pipefail
# gh supplies the GraphQL variable $endCursor on each page.
# shellcheck disable=SC2016
gh api graphql --paginate -f query='
  query($endCursor: String) {
    repository(owner: "ubugeeei-prod", name: "lyren") {
      issues(first: 100, states: OPEN, after: $endCursor) {
        totalCount
        pageInfo { hasNextPage endCursor }
        nodes { number labels(first: 100) { totalCount nodes { name } } }
      }
    }
  }' | jq -cse '
    map(.data.repository.issues) as $pages |
    [$pages[].nodes[]] as $rows |
    ($rows | length) as $n |
    if all(.[]; .errors == null) and $pages[-1].pageInfo.hasNextPage == false
       and all($pages[]; .totalCount == $n)
       and ($rows | unique_by(.number) | length) == $n
       and all($rows[]; .labels.totalCount == (.labels.nodes | length))
    then $rows | map({number, labels: [.labels.nodes[].name]})
    else error("Incomplete GitHub issue or label list")
    end'
