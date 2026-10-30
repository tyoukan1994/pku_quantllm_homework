import json

import pandas as pd
import streamlit as st

from ..evolution import EvolutionConfig, EvolutionStore
from ..research import experiment_config
from ..platform.runs import read_json


def render(root, settings):
    store = EvolutionStore(root)
    st.subheader("策略演化")
    st.caption("候选与变异 → 同规则评价 → 多目标选择 → 保留多样性；研究预算用尽后自动停止。")
    with st.form("evolution_form"):
        columns = st.columns(3)
        population = columns[0].number_input("每代候选", 4, 24, 8)
        generations = columns[1].number_input("迭代代数", 1, 10, 3)
        seed = columns[2].number_input("随机种子", 1, 100000000, 20261030)
        symbols_text = st.text_area("股票代码（留空为数据全量）", key="evolution_symbols")
        benchmark = st.text_input("外部基准CSV（可选，date/net_value）")
        st.caption("默认训练2021/2022/2023三个独立年度，2020数据预热；2024确认不进入演化循环，2025—2026不读取。已有历史曾被查看，不称新盲测。")
        submitted = st.form_submit_button("开始自主演化", type="primary")
    if submitted:
        try:
            config = EvolutionConfig(population=int(population), generations=int(generations), seed=int(seed))
            symbols = [symbol.strip() for symbol in symbols_text.replace("，", ",").split(",") if symbol.strip()]
            progress = st.progress(0, text="准备基准及训练折")
            identifier = store.search(settings["data_path"], settings.get("metadata_path"), config,
                experiment_config(min_history=120, liquidation_window=20), symbols or None, benchmark.strip() or None,
                lambda fraction, message: progress.progress(fraction, text=message))
            progress.empty()
            st.session_state["evolution_active"] = identifier
            st.success("演化已结束，完整试验与冻结结果已保存")
        except Exception as error:
            st.error(str(error))
    records = store.list()
    if not records:
        st.info("暂无演化记录；运行后可逐代查看候选、淘汰原因与谱系。")
        return
    lookup = {record["id"]: record for record in records}
    identifiers = list(lookup)
    active = st.session_state.get("evolution_active", identifiers[0])
    identifier = st.selectbox("演化研究", identifiers, index=identifiers.index(active) if active in identifiers else 0)
    study = lookup[identifier]
    protocol = read_json(store.path(identifier) / "protocol.json")
    count = len(protocol["symbols"]) if protocol["symbols"] else "数据全量"
    st.caption(f"本记录初始资金 {protocol['account']['initial_cash']:,.0f}元 · 股票范围 {count} · 基准：{protocol['benchmark']}")
    if study.get("error"):
        st.error(study["error"])
    rows = study["candidates"]
    if not rows:
        return
    maximum = max(row["generation"] for row in rows)
    generation = st.slider("演化进度（代）", 0, maximum, maximum) if maximum else 0
    visible = [row for row in rows if row["generation"] <= generation]
    columns = st.columns(3)
    columns[0].metric("已验证候选", len(visible))
    columns[1].metric("训练通过", sum(bool(row.get("qualified")) for row in visible))
    columns[2].metric("累计候选家族", len({row["genome"]["mode"] for row in visible}))
    st.dataframe(pd.DataFrame([{"候选": row["id"], "代": row["generation"], "家族": row["genome"]["mode"],
        "操作": row["operation"], "训练通过": row.get("qualified", False), "分数": row.get("score"),
        "最弱年度超额": row.get("worst_active"), "最差回撤": row.get("worst_drawdown"),
        "状态": row["status"], "错误": row.get("error", "")} for row in visible]), hide_index=True, width="stretch")
    graph = ['digraph G { rankdir=LR;']
    for row in visible:
        color = "#2879f4" if row.get("qualified") else "#8995a7"
        graph.append(f'"{row["id"]}" [label="G{row["generation"]} {row["genome"]["mode"]}",color="{color}"];')
        for parent in row["parents"]:
            graph.append(f'"{parent}" -> "{row["id"]}";')
    st.graphviz_chart("\n".join(graph + ["}"]))
    st.dataframe(pd.DataFrame(study["generations"]), hide_index=True, width="stretch")
    st.caption("默认基准为同资金、同费用及容量限制的流动性等权控制账户，不是沪深300，不能把控制账户超额冒充市场alpha。")
    if study["winner"]:
        st.write("冻结候选：" + study["winner"])
        if study["confirmation_status"] == "not_started" and st.button("仅确认冻结胜出者（2024）"):
            try:
                with st.spinner("独立确认，不回流演化"):
                    store.confirm(identifier)
                st.rerun()
            except Exception as error:
                st.error(str(error))
    else:
        st.warning("目前没有候选通过训练门槛，不将最高分包装为稳定超额策略。")
    if study.get("confirmation"):
        st.json(study["confirmation"])
    st.download_button("下载演化记录", json.dumps(study, ensure_ascii=False, indent=2), "evolution.json", "application/json")
