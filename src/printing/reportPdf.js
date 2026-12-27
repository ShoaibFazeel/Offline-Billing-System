import configService from "../services/ConfigService"
import { createDailyReportData, createSalesReportData } from "./documentData"
import { createPdf } from "./pdf"

/** What each report prints besides its rows */
const DETAILS = {
  item: (filters, product) => ({
    productName: product.productName || "N/A",
    productCompany: product.companyName || "N/A",
    packing: product.containerSize,
  }),
  itemCompany: (filters) => ({ itemName: filters.selectedItemName, itemCompany: filters.selectedCompanyForItem || "All Companies" }),
  company: (filters) => ({ itemName: "All Items", itemCompany: filters.companyReportFilter }),
}

/** product is the chosen one of the item report */
export async function createReportPdf({ report, filters, product }) {
  const { reportType, dateFilter } = filters
  const companyInfo = await window.api.getCompanyInfo()
  if (reportType === "daily") return createPdf("dailyReport", createDailyReportData({ groups: report.groups, companyInfo, dateFilter }))

  const details = DETAILS[reportType](filters, product)
  return createPdf(`${reportType}Report`, createSalesReportData({ sales: report.sales, details, companyInfo, dateFilter }))
}

export function getReportFileName(filters, product) {
  const names = {
    daily: ["DailySaleReport"],
    item: ["ItemReport", product?.productName || "Product"],
    itemCompany: ["ItemCompanyReport", filters.selectedItemName, filters.selectedCompanyForItem || "AllCompanies"],
    company: ["CompanyItemReport", filters.companyReportFilter],
  }[filters.reportType]
  return `${[...names, configService.getTodayIsoDate()].join("-").replace(/\s+/g, "_")}.pdf`
}
