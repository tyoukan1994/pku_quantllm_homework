import pandas as pd
import streamlit as st


VARIANTS = {"raw": "原始因子", "intersection": "开发期冻结股票池交集", "neutral": "行业/规模中性化"}


def render_forward(tables, variant, request):
    folds = tables["walk_forward"]
    folds = folds[folds.variant == variant]
    validation = tables["score_validation"]
    validation = validation[validation.variant == variant]
    st.caption("开发截止 " + request["config"]["development_end"] + " · 每次只用当时已兑现IC冻结诊断，再评价之后的完整阶段；尾段不凑数。")
    if not validation.empty:
        row = validation.iloc[0]
        columns = st.columns(4)
        columns[0].metric("完整且可评分阶段", int(row.folds))
        columns[1].metric("评分AUC", f"{row.score_auc:.3f}" if pd.notna(row.score_auc) else "—")
        columns[2].metric("选择组－未选择组IC", f"{row.selection_delta:.3f}" if pd.notna(row.selection_delta) else "—")
        columns[3].metric("研究验证", "有研究支持" if row.validated_for_research else "未获支持")
    st.dataframe(validation, hide_index=True, width="stretch")
    st.dataframe(folds, hide_index=True, width="stretch")
    if not folds.empty:
        frame = folds.set_index(pd.to_datetime(folds.cutoff))
        st.line_chart(frame[["score"]])
        st.bar_chart(frame[["future_ic"]])
    st.caption("评分是固定50%近期方向一致率＋50%多窗口正向比例，不是胜率。AUC、选择差异和下期IC用于检验它，而非按结果重调分数。IC改善不等于扣费交易收益改善。")
    st.info("历史区间此前已查看：本次为固定规则的回溯前推检验，不称为新盲测。" if request["config"].get("previously_viewed", True)
            else "使用者标记后段未查看；系统只能检查时序与配置冻结，不能保证研究者从未接触该区间。")


def render_conditions(tables, variant):
    conditional = tables["conditional"]
    if "variant" in conditional:
        conditional = conditional[conditional.variant == variant]
    st.dataframe(conditional, hide_index=True, width="stretch")
    pool = tables["pool_drift"]
    if not pool.empty:
        frame = pool.set_index(pd.to_datetime(pool.date))
        st.line_chart(frame[[name for name in ("pool_jaccard", "cohort_fraction", "coverage") if name in frame]])
        st.dataframe(pool.tail(30), hide_index=True, width="stretch")
    st.caption("市场状态来自当日液体股票池的价格/成交额代理，不冒充指数；高低阈值只用此前252日，至少60日预热。交集股票池在开发截止日冻结，不用未来仍存续名单回填过去。")


def render_robustness(tables, variant):
    for title, name in (("分块Bootstrap", "bootstrap"), ("事后结构突变扫描", "break_tests"), ("非重叠抽样相位", "phases")):
        st.markdown("**" + title + "**")
        frame = tables[name]
        st.dataframe(frame[frame.variant == variant], hide_index=True, width="stretch")
    st.caption("突变p值先按每条序列的最大扫描统计量校准，再与本次请求的均值、条件、前推选择及评分AUC检验合并做Holm校正。p值为块Bootstrap近似，依赖块长与平稳近似；不控制反复新建研究的误报。候选突变日是事后定位，不回填历史警报。")


def render_comparison(tables, request):
    st.dataframe(tables["comparison"], hide_index=True, width="stretch")
    st.caption("比较同时列出相同日期/有效暴露样本上的原始IC，避免把不同股票覆盖或不同时期误当中性化效果。中性化IC为因子秩与收益秩对当时已知行业/对数市值残差的相关性。")
    if request["config"].get("neutralize", "none") == "none":
        st.info("本次未启用中性化。需要自备带available_date的历史行业/市值CSV；当前本机没有该数据，不以当前值回填。")


def render_library(store):
    from ..factor_library import FACTOR_TEMPLATE
    import json

    if store is None:
        st.caption("未配置自定义因子存储")
        return
    records = store.list()
    choices = {"new": "新建因子", **{record["id"]: record["name"] + f" · v{record['revision']}" for record in records}}
    identifier = st.selectbox("编辑因子", list(choices), format_func=choices.get, key="factor_library_item")
    record = store.snapshot(identifier) if identifier != "new" else {"name": "自定义反转", "parameters": {"lookback": 20}, "source": FACTOR_TEMPLATE}
    with st.form("factor_library_form", border=True):
        name = st.text_input("因子名称", record["name"])
        parameters = st.text_area("因子参数（JSON）", json.dumps(record["parameters"], ensure_ascii=False), height=70)
        source = st.text_area("Python因子源码", record["source"], height=260)
        saved = st.form_submit_button("保存新版本", type="primary")
    st.caption("compute(context, **parameters)返回股票代码索引的Series。保存只检查语法；实际评价会执行本机Python，不是安全沙箱，不运行不信任的代码。历史版本和评价快照不覆盖。")
    if saved:
        try:
            store.save(name, source, json.loads(parameters), None if identifier == "new" else identifier)
            st.success("已保存；新建评价时可选用该因子")
            st.rerun()
        except Exception as error:
            st.error(str(error))
