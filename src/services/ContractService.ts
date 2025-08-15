import { prisma } from '../config/database';
import puppeteer from 'puppeteer';
import handlebars from 'handlebars';
import fs from 'fs/promises';
import path from 'path';
import { logger } from '../config/logger';

export interface ContractData {
  contractNumber: string;
  tenant: {
    name: string;
    document?: string;
    address?: any;
    phone?: string;
    email?: string;
  };
  customer: {
    name: string;
    document: string;
    email?: string;
    phone: string;
    address?: any;
  };
  order: {
    orderNumber: string;
    startDate: Date;
    endDate: Date;
    totalAmount: number;
    items: Array<{
      productName: string;
      quantity: number;
      dailyRate: number;
      totalAmount: number;
      serialNumbers?: string[];
    }>;
  };
  terms: string;
  createdAt: Date;
  user: {
    name: string;
    email: string;
  };
}

export class ContractService {
  private static contractTemplate = `
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <title>Contrato de Locação - {{contractNumber}}</title>
    <style>
        body {
            font-family: Arial, sans-serif;
            font-size: 12px;
            line-height: 1.4;
            margin: 20px;
            color: #333;
        }
        .header {
            text-align: center;
            margin-bottom: 30px;
            border-bottom: 2px solid #333;
            padding-bottom: 20px;
        }
        .company-name {
            font-size: 24px;
            font-weight: bold;
            margin-bottom: 10px;
        }
        .contract-number {
            font-size: 16px;
            font-weight: bold;
            color: #666;
        }
        .section {
            margin-bottom: 25px;
        }
        .section-title {
            font-size: 14px;
            font-weight: bold;
            margin-bottom: 10px;
            text-transform: uppercase;
            border-bottom: 1px solid #ccc;
            padding-bottom: 5px;
        }
        .party-info {
            background-color: #f9f9f9;
            padding: 15px;
            border-radius: 5px;
            margin-bottom: 15px;
        }
        .items-table {
            width: 100%;
            border-collapse: collapse;
            margin-bottom: 20px;
        }
        .items-table th,
        .items-table td {
            border: 1px solid #ddd;
            padding: 8px;
            text-align: left;
        }
        .items-table th {
            background-color: #f2f2f2;
            font-weight: bold;
        }
        .total-row {
            font-weight: bold;
            background-color: #f9f9f9;
        }
        .terms {
            background-color: #f5f5f5;
            padding: 15px;
            border-radius: 5px;
            text-align: justify;
        }
        .signature-section {
            margin-top: 50px;
            display: flex;
            justify-content: space-between;
        }
        .signature-box {
            width: 45%;
            text-align: center;
            border-top: 1px solid #333;
            padding-top: 10px;
        }
        .footer {
            margin-top: 30px;
            text-align: center;
            font-size: 10px;
            color: #666;
        }
        @media print {
            body { margin: 0; }
            .signature-section { page-break-inside: avoid; }
        }
    </style>
</head>
<body>
    <div class="header">
        <div class="company-name">{{tenant.name}}</div>
        <div class="contract-number">Contrato de Locação Nº {{contractNumber}}</div>
        <div>Data: {{formatDate createdAt}}</div>
    </div>

    <div class="section">
        <div class="section-title">Locador</div>
        <div class="party-info">
            <strong>{{tenant.name}}</strong><br>
            {{#if tenant.document}}Documento: {{tenant.document}}<br>{{/if}}
            {{#if tenant.phone}}Telefone: {{tenant.phone}}<br>{{/if}}
            {{#if tenant.email}}E-mail: {{tenant.email}}<br>{{/if}}
            {{#if tenant.address}}
            Endereço: {{tenant.address.street}}, {{tenant.address.number}}
            {{#if tenant.address.complement}}, {{tenant.address.complement}}{{/if}}<br>
            {{tenant.address.neighborhood}} - {{tenant.address.city}}/{{tenant.address.state}}<br>
            CEP: {{tenant.address.zipCode}}
            {{/if}}
        </div>
    </div>

    <div class="section">
        <div class="section-title">Locatário</div>
        <div class="party-info">
            <strong>{{customer.name}}</strong><br>
            Documento: {{customer.document}}<br>
            Telefone: {{customer.phone}}<br>
            {{#if customer.email}}E-mail: {{customer.email}}<br>{{/if}}
            {{#if customer.address}}
            Endereço: {{customer.address.street}}, {{customer.address.number}}
            {{#if customer.address.complement}}, {{customer.address.complement}}{{/if}}<br>
            {{customer.address.neighborhood}} - {{customer.address.city}}/{{customer.address.state}}<br>
            CEP: {{customer.address.zipCode}}
            {{/if}}
        </div>
    </div>

    <div class="section">
        <div class="section-title">Detalhes da Locação</div>
        <p><strong>Pedido:</strong> {{order.orderNumber}}</p>
        <p><strong>Período:</strong> {{formatDate order.startDate}} até {{formatDate order.endDate}}</p>
        <p><strong>Duração:</strong> {{calculateDays order.startDate order.endDate}} dia(s)</p>
        
        <table class="items-table">
            <thead>
                <tr>
                    <th>Item</th>
                    <th>Quantidade</th>
                    <th>Diária</th>
                    <th>Total</th>
                    {{#if order.items.[0].serialNumbers}}<th>Números de Série</th>{{/if}}
                </tr>
            </thead>
            <tbody>
                {{#each order.items}}
                <tr>
                    <td>{{productName}}</td>
                    <td>{{quantity}}</td>
                    <td>R$ {{formatCurrency dailyRate}}</td>
                    <td>R$ {{formatCurrency totalAmount}}</td>
                    {{#if serialNumbers}}<td>{{join serialNumbers ", "}}</td>{{/if}}
                </tr>
                {{/each}}
                <tr class="total-row">
                    <td colspan="3"><strong>TOTAL GERAL</strong></td>
                    <td><strong>R$ {{formatCurrency order.totalAmount}}</strong></td>
                    {{#if order.items.[0].serialNumbers}}<td></td>{{/if}}
                </tr>
            </tbody>
        </table>
    </div>

    <div class="section">
        <div class="section-title">Termos e Condições</div>
        <div class="terms">
            {{{terms}}}
        </div>
    </div>

    <div class="signature-section">
        <div class="signature-box">
            <div>{{tenant.name}}</div>
            <div><small>Locador</small></div>
        </div>
        <div class="signature-box">
            <div>{{customer.name}}</div>
            <div><small>Locatário</small></div>
        </div>
    </div>

    <div class="footer">
        <p>Contrato gerado em {{formatDate createdAt}} por {{user.name}} ({{user.email}})</p>
        <p>Este documento foi gerado eletronicamente e possui validade legal.</p>
    </div>
</body>
</html>`;

  /**
   * Generate contract HTML content
   */
  static async generateContractHTML(contractData: ContractData): Promise<string> {
    // Register Handlebars helpers
    handlebars.registerHelper('formatDate', (date: Date) => {
      return new Intl.DateTimeFormat('pt-BR').format(new Date(date));
    });

    handlebars.registerHelper('formatCurrency', (amount: number) => {
      return new Intl.NumberFormat('pt-BR', {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
      }).format(amount);
    });

    handlebars.registerHelper('calculateDays', (startDate: Date, endDate: Date) => {
      const timeDiff = new Date(endDate).getTime() - new Date(startDate).getTime();
      return Math.max(1, Math.ceil(timeDiff / (1000 * 3600 * 24)));
    });

    handlebars.registerHelper('join', (array: string[], separator: string) => {
      return array ? array.join(separator) : '';
    });

    const template = handlebars.compile(this.contractTemplate);
    return template(contractData);
  }

  /**
   * Generate contract PDF
   */
  static async generateContractPDF(contractData: ContractData): Promise<Buffer> {
    const html = await this.generateContractHTML(contractData);
    
    let browser;
    try {
      browser = await puppeteer.launch({
        headless: true,
        args: ['--no-sandbox', '--disable-setuid-sandbox']
      });

      const page = await browser.newPage();
      await page.setContent(html, { waitUntil: 'networkidle0' });

      const pdf = await page.pdf({
        format: 'A4',
        margin: {
          top: '20mm',
          right: '15mm',
          bottom: '20mm',
          left: '15mm'
        },
        printBackground: true
      });

      return Buffer.from(pdf);
    } catch (error) {
      logger.error('Error generating PDF:', error);
      throw new Error('Failed to generate contract PDF');
    } finally {
      if (browser) {
        await browser.close();
      }
    }
  }

  /**
   * Save contract PDF to file system
   */
  static async saveContractPDF(contractNumber: string, pdfBuffer: Buffer): Promise<string> {
    const uploadsDir = path.join(process.cwd(), 'uploads', 'contracts');
    
    // Ensure directory exists
    try {
      await fs.access(uploadsDir);
    } catch {
      await fs.mkdir(uploadsDir, { recursive: true });
    }

    const filename = `contract-${contractNumber}-${Date.now()}.pdf`;
    const filepath = path.join(uploadsDir, filename);

    await fs.writeFile(filepath, pdfBuffer);

    return filepath;
  }

  /**
   * Create contract with PDF generation
   */
  static async createContract(
    tenantId: string,
    orderId: string,
    terms: string,
    userId: string
  ): Promise<{ contractId: string; pdfPath: string }> {
    // Get order with all related data
    const order = await prisma.order.findUnique({
      where: { id: orderId, tenantId },
      include: {
        customer: true,
        orderItems: {
          include: {
            product: true,
            item: true
          }
        },
        tenant: true
      }
    });

    if (!order) {
      throw new Error('Order not found');
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { name: true, email: true }
    });

    if (!user) {
      throw new Error('User not found');
    }

    // Generate contract number
    const contractCount = await prisma.contract.count({
      where: { tenantId }
    });
    const contractNumber = `CT${String(contractCount + 1).padStart(6, '0')}`;

    // Prepare contract data
    const contractData: ContractData = {
      contractNumber,
      tenant: {
        name: order.tenant.name,
        document: order.tenant.settings?.document || undefined,
        address: order.tenant.settings?.address || undefined,
        phone: order.tenant.settings?.phone || undefined,
        email: order.tenant.settings?.email || undefined
      },
      customer: {
        name: order.customer.name,
        document: order.customer.document,
        email: order.customer.email || undefined,
        phone: order.customer.phone,
        address: order.customer.address || undefined
      },
      order: {
        orderNumber: order.orderNumber,
        startDate: order.startDate,
        endDate: order.endDate,
        totalAmount: parseFloat(order.totalAmount.toString()),
        items: order.orderItems.map(item => ({
          productName: item.product.name,
          quantity: item.quantity,
          dailyRate: parseFloat(item.dailyRate.toString()),
          totalAmount: parseFloat(item.totalAmount.toString()),
          serialNumbers: item.item ? [item.item.serialNumber] : undefined
        }))
      },
      terms,
      createdAt: new Date(),
      user: {
        name: user.name,
        email: user.email
      }
    };

    // Generate HTML and PDF
    const htmlContent = await this.generateContractHTML(contractData);
    const pdfBuffer = await this.generateContractPDF(contractData);
    const pdfPath = await this.saveContractPDF(contractNumber, pdfBuffer);

    // Create contract in database
    const contract = await prisma.contract.create({
      data: {
        contractNumber,
        orderId,
        customerId: order.customerId,
        userId,
        tenantId,
        startDate: order.startDate,
        endDate: order.endDate,
        terms,
        htmlContent,
        pdfPath
      }
    });

    return {
      contractId: contract.id,
      pdfPath
    };
  }

  /**
   * Get contract data for display
   */
  static async getContractData(contractId: string, tenantId: string): Promise<ContractData | null> {
    const contract = await prisma.contract.findUnique({
      where: { id: contractId, tenantId },
      include: {
        order: {
          include: {
            orderItems: {
              include: {
                product: true,
                item: true
              }
            }
          }
        },
        customer: true,
        user: true,
        tenant: true
      }
    });

    if (!contract) {
      return null;
    }

    return {
      contractNumber: contract.contractNumber,
      tenant: {
        name: contract.tenant.name,
        document: contract.tenant.settings?.document || undefined,
        address: contract.tenant.settings?.address || undefined,
        phone: contract.tenant.settings?.phone || undefined,
        email: contract.tenant.settings?.email || undefined
      },
      customer: {
        name: contract.customer.name,
        document: contract.customer.document,
        email: contract.customer.email || undefined,
        phone: contract.customer.phone,
        address: contract.customer.address || undefined
      },
      order: {
        orderNumber: contract.order.orderNumber,
        startDate: contract.order.startDate,
        endDate: contract.order.endDate,
        totalAmount: parseFloat(contract.order.totalAmount.toString()),
        items: contract.order.orderItems.map(item => ({
          productName: item.product.name,
          quantity: item.quantity,
          dailyRate: parseFloat(item.dailyRate.toString()),
          totalAmount: parseFloat(item.totalAmount.toString()),
          serialNumbers: item.item ? [item.item.serialNumber] : undefined
        }))
      },
      terms: contract.terms,
      createdAt: contract.createdAt,
      user: {
        name: contract.user.name,
        email: contract.user.email
      }
    };
  }

  /**
   * Default contract terms template
   */
  static getDefaultTerms(): string {
    return `
<h3>TERMOS E CONDIÇÕES DE LOCAÇÃO</h3>

<p><strong>1. OBJETO DO CONTRATO</strong><br>
O presente contrato tem por objeto a locação dos equipamentos/produtos descritos acima, nas condições aqui estabelecidas.</p>

<p><strong>2. PRAZO</strong><br>
A locação terá início na data especificada e término conforme estabelecido, podendo ser prorrogada mediante acordo entre as partes.</p>

<p><strong>3. VALOR E FORMA DE PAGAMENTO</strong><br>
O valor total da locação está especificado acima e deverá ser pago conforme as condições acordadas.</p>

<p><strong>4. RESPONSABILIDADES DO LOCATÁRIO</strong><br>
4.1. Utilizar os equipamentos de forma adequada e conforme sua destinação;<br>
4.2. Manter os equipamentos em perfeito estado de conservação;<br>
4.3. Não transferir a terceiros os equipamentos locados;<br>
4.4. Comunicar imediatamente qualquer defeito ou dano;</p>

<p><strong>5. RESPONSABILIDADES DO LOCADOR</strong><br>
5.1. Entregar os equipamentos em perfeito estado de funcionamento;<br>
5.2. Prestar suporte técnico quando necessário;</p>

<p><strong>6. DANOS E PERDAS</strong><br>
O locatário será responsável por quaisquer danos causados aos equipamentos durante o período de locação.</p>

<p><strong>7. DEVOLUÇÃO</strong><br>
Os equipamentos deverão ser devolvidos nas mesmas condições em que foram entregues, na data estabelecida.</p>

<p><strong>8. MULTA POR ATRASO</strong><br>
Em caso de atraso na devolução, será cobrada multa diária de 50% sobre o valor da diária.</p>

<p><strong>9. FORO</strong><br>
Fica eleito o foro da comarca onde está localizada a sede do locador para dirimir quaisquer questões oriundas do presente contrato.</p>

<p>As partes declaram estar de acordo com os termos acima e assinam o presente contrato.</p>
    `.trim();
  }
}
